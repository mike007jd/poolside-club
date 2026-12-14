// Ship the small precompiled module so game builds need no native compiler.
// clang --target=wasm32 -nostdlib -O3 -mbulk-memory -msimd128 -ffp-contract=off libs/ripples.c \
//   -Wl,--no-entry,-z,stack-size=0,--stack-first,--strip-all,--export-memory \
//   -Wl,--export=height,--export=velocity,--export=foam,--export=drag,--export=pixels \
//   -Wl,--export=advance,--export=pack,--export=impulse,--export=shift -o libs/ripples.wasm
// CPU height field. Keep the JS solver's binary64 expression order and
// round to binary32 only on writing the same values to the grid.
#include <wasm_simd128.h>
typedef unsigned char byte;
typedef double Pair __attribute__((vector_size(16)));
enum { N=144, SIZE=N*N };
float height[SIZE], velocity[SIZE], foam[SIZE], drag[9*N];
byte pixels[SIZE*4];

static inline void slide(float *data,int skip) {
  int start=skip<0?-skip:0,end=skip>0?skip:0;
  int n=SIZE-start-end;
  __builtin_memmove(data+start,data+end,n*sizeof(float));
  __builtin_memset(data+(start?0:n),0,(start+end)*sizeof(float));
}
void shift(int skip) {
  if(skip>SIZE)skip=SIZE;
  if(skip< -SIZE)skip=-SIZE;
  slide(height,skip);slide(velocity,skip);slide(foam,skip);
}
// The particle generator shares this stream with the foam. Return the
// seed after exactly one LCG step per affected grid cell.
unsigned impulse(double x,double z,double r,double amount,double bubbles,double vx,double vz,unsigned seed) {
  double inv=1./r;
  int left=__builtin_ceil(x-r),top=__builtin_ceil(z-r);
  if(left<1)left=1;
  if(top<1)top=1;
  for(int j=top;j<N-1 && j<=z+r;j++){
    double dz=(j-z)*inv;
    for(int i=left;i<N-1 && i<=x+r;i++){
      double dx=(i-x)*inv,d=dx*dx+dz*dz;
      if(d>=1.)continue;
      int k=i+j*N;
      double response=(1.-d)*(1.-d);
      velocity[k]+=amount*response*(4.*d-1.+1.75*(vx*dx+vz*dz));
      seed=seed*1664525u+1013904223u;
      double a=foam[k]+bubbles*response*(.29+.98*(seed/4294967296.));
      foam[k]=a>1.?1.:a;
    }
  }
  return seed;
}

static inline Pair pair(float *x) {
  return wasm_f64x2_promote_low_f32x4(wasm_v128_load64_zero(x));
}
static inline v128_t bound(v128_t a,double x) {
  return wasm_f64x2_pmax(wasm_f64x2_splat(-x),wasm_f64x2_pmin(wasm_f64x2_splat(x),a));
}
static inline void save(float *to, v128_t x) {
  wasm_v128_store64_lane(to,wasm_f32x4_demote_f64x2_zero(x),0);
}
static inline v128_t two(int k) {
  Pair dx=pair(height+k-1)-pair(height+k+1);
  Pair dz=pair(height+k-N)-pair(height+k+N);
  const double mid=128.,slope=3120.;
  v128_t r=wasm_i32x4_trunc_sat_f64x2_zero(mid+dx*slope);
  v128_t g=wasm_i32x4_trunc_sat_f64x2_zero(mid+dz*slope);
  v128_t b=wasm_i32x4_trunc_sat_f64x2_zero(mid+pair(height+k)*2550);
  v128_t a=wasm_i32x4_trunc_sat_f64x2_zero(pair(foam+k)*255);
  v128_t rg=wasm_i16x8_narrow_i32x4(r,g), ba=wasm_i16x8_narrow_i32x4(b,a);
  return wasm_i16x8_shuffle(rg,ba,0,4,8,12,1,5,9,13);
}

static inline void speed(int k,int scale) {
  Pair lap=pair(height+k-1)+pair(height+k+1)+pair(height+k-N)+pair(height+k+N)-pair(height+k)*4;
  Pair next=(pair(velocity+k)+.287*lap)*pair(drag+scale);
  save(velocity+k,bound(next,.024));
}
static inline void carry(int k) {
  save(height+k,bound((pair(height+k)+pair(velocity+k))*.982,.049));
  save(foam+k,pair(foam+k)*.934);
}
static inline void shade(int k) {
  wasm_v128_store(pixels+4*k,wasm_u8x16_narrow_i16x8(two(k),two(k+2)));
}
void pack(void) {
  for(int k=N;k<SIZE-N;k+=4)shade(k);
}
// The stencil consumes the previous row of heights. Once the next row
// of velocities exists, update those heights in place. One more row
// behind, all neighbours of a texel are final and still in cache.
void advance(void) {
  for(int j=1;j<=N;j++){
    if(j<N-1){
      int edge=j<8?j:j<N-8?8:N-1-j;
      #pragma clang loop unroll_count(4)
      for(int i=0;i<N;i+=2)speed(j*N+i,edge*N+i);
    }
    if(j>1 && j<N){
      #pragma clang loop unroll_count(4)
      for(int i=(j-1)*N;i<j*N;i+=2)carry(i);
    }
    if(j>2)for(int i=(j-2)*N;i<(j-1)*N;i+=4)shade(i);
  }
}
