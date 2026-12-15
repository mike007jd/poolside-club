// Offline only. Input triangles and UV charts come from art/irradiance.cjs.
// Embree 4 traces diffuse skylight, a short secondary bounce and the paper
// lanterns. Output R is local irradiance, G is sqrt(lantern irradiance).
#include <embree4/rtcore.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

using namespace std;
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(float a)const{return {x*a,y*a,z*a};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V unit(V a){return a*(1.f/sqrtf(max(1.e-18f,dot(a,a))));}
float sat(float a){return clamp(a,0.f,1.f);}
struct Vertex{V p;float u,v;};
struct Face{float tag;V n;Vertex t[3];};
struct Sample{V p,n;float error=4;};
struct Header{uint32_t size,room,count;};
static_assert(sizeof(Face)==76 && sizeof(Header)==12);

// Assign border texels to the nearest chart edge. Dilation must never
// average the underside of a beam with the sunlit face above it.
void raster(vector<Sample>& map,int w,const Face& face){
    if(!face.t[0].u&&!face.t[0].v)return;
    V q[3],p[3];
    for(int i=0;i<3;i++){
        p[i]=face.t[i].p;
        q[i]={face.t[i].u*w-.5f,face.t[i].v*w-.5f,0};
    }
    V n=unit(cross(p[1]-p[0],p[2]-p[0]));
    if(dot(n,face.n)<0)n=n*(-1);
    const float area=cross(q[1]-q[0],q[2]-q[0]).z;
    if(abs(area)<1.e-6f||dot(n,n)<.5f)return;
    const int x0=max(0,int(min({q[0].x,q[1].x,q[2].x}))-2);
    const int y0=max(0,int(min({q[0].y,q[1].y,q[2].y}))-2);
    const int x1=min(w-1,int(max({q[0].x,q[1].x,q[2].x}))+2);
    const int y1=min(w-1,int(max({q[0].y,q[1].y,q[2].y}))+2);
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
        Sample& hit=map[y*w+x];
        V s={float(x),float(y),0};
        float a=cross(q[1]-s,q[2]-s).z/area,b=cross(q[2]-s,q[0]-s).z/area;
        if(a>=0&&b>=0&&a+b<=1){
            hit={p[0]*a+p[1]*b+p[2]*(1-a-b),n,0};
        }else for(int j=0;j<3;j++){
            int k=(j+1)%3;
            V edge=q[k]-q[j];
            float t=sat(dot(s-q[j],edge)/dot(edge,edge));
            V d=s-q[j]-edge*t;
            if(dot(d,d)<hit.error)hit={p[j]+(p[k]-p[j])*t,n,dot(d,d)};
        }
    }
}

struct Scene {
    RTCDevice device=rtcNewDevice(nullptr);
    RTCScene scene=rtcNewScene(device);
    vector<bool> emitters;
    Scene(const vector<Face>& faces,bool courtyard){
        auto mesh=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
        auto vertices=(V*)rtcSetNewGeometryBuffer(mesh,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,12,faces.size()*3);
        auto index=(unsigned*)rtcSetNewGeometryBuffer(mesh,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,12,faces.size());
        unsigned j=0;
        for(const auto& f:faces)emitters.push_back(f.tag==32||f.tag==33||f.tag==60);
        for(const auto& f:faces)for(const auto& v:f.t){
            // The paper is the area emitter. Its frame still casts a shadow.
            vertices[j]=courtyard&&f.tag==22?V{}:v.p;
            index[j]=j;j++;
        }
        rtcCommitGeometry(mesh);rtcAttachGeometry(scene,mesh);rtcReleaseGeometry(mesh);rtcCommitScene(scene);
    }
    ~Scene(){rtcReleaseScene(scene);rtcReleaseDevice(device);}
    float trace(V p,V d,float far,V* normal=nullptr,bool* emissive=nullptr)const{
        RTCRayHit r{};
        r.ray={p.x,p.y,p.z,.001f,d.x,d.y,d.z,0,far,~0u,0,0};
        r.hit.geomID=RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene,&r);
        if(normal&&r.hit.geomID!=RTC_INVALID_GEOMETRY_ID){
            if(emissive)*emissive=emitters[r.hit.primID];
            V n=unit({r.hit.Ng_x,r.hit.Ng_y,r.hit.Ng_z});
            *normal=dot(n,d)>0?n*(-1):n;
        }
        return r.ray.tfar;
    }
};
struct Basis {
    V n,u,v;
    Basis(V n):n(n),u(unit(cross(n,abs(n.y)<.8f?V{0,1,0}:V{1,0,0}))),v(cross(n,u)){}
    V cosine(float t,float angle)const{
        return (u*cosf(angle)+v*sinf(angle))*sqrtf(t)+n*sqrtf(1-t);
    }
};
constexpr float turn=6.28318530718f;
float fract(float x){return x-floorf(x);}
V lampCentre(V p){
    // Positions from venues.lampion, converted from the authoring frame.
    V centre=p.z>5.35f?V{1.32f,2.57f,9.45f}:V{3.69f,2.39f,p.z>-1.61f?1.25f:-4.47f};
    centre.x=copysignf(centre.x,p.x);
    return centre;
}
float lantern(const Scene& scene,V p,V n,float u,float v){
    V d=lampCentre(p)+V{.119f*cosf(turn*u),.5f*(v-.5f),.119f*sinf(turn*u)}-p;
    float r2=dot(d,d);
    if(r2>10||dot(n,d)<=0)return 0;
    float r=sqrtf(r2);d=d*(1/r);
    if(scene.trace(p,d,r)<r)return 0;
    return .56f*dot(n,d)*sat(1-r2*.1f)/(.22f+r2);
}
struct Light{float sky=0,lamp=0;};
Light gather(const Scene& scene,V p,V n,int count,bool rain,float angle){
    const Basis basis(n);
    p=p+n*.003f;
    Light sum;
    for(int j=0;j<count;j++){
        float t=(j+.5f)/count,u=fract(angle+j*.618034f);
        V d=basis.cosine(t,turn*u),other{};
        constexpr float reach=1.45f;
        bool emitter=false;
        float r=scene.trace(p,d,reach,&other,&emitter);
        float sky=.87f+.13f*d.y;
        if(r<reach){
            V hit=p+d*r+other*.003f;
            V bounce=Basis(other).cosine(fract(.41f+j*.7548777f),turn*fract(angle+.5698403f*j));
            float light=scene.trace(hit,bounce,reach)/reach;
            float close=1-r/reach;
            // Short-range residual only. The broad irradiance and long
            // shadows are already present in the halls' Cycles atlases.
            float reflected=emitter?2.6f:.26f*light*(.88f+.12f*bounce.y);
            sky+=close*close*(reflected-sky);
            if(rain)sum.lamp+=.26f*close*lantern(scene,hit,other,t,u);
        }
        sum.sky+=sky;
        if(rain)sum.lamp+=lantern(scene,p,n,u,t);
    }
    return {sum.sky/count,sum.lamp/count};
}
int main(int argc,char**argv){
    if(argc<2)return 1;
    ifstream input(argv[1],ios::binary);
    Header h{};
    if(!input.read((char*)&h,sizeof(h))||h.size>4096||h.count>2000000)return 1;
    vector<Face> faces(h.count);
    if(!input.read((char*)faces.data(),faces.size()*sizeof(Face)))return 1;
    int w=h.size;
    vector<Sample> samples(w*w);
    for(const auto& f:faces)raster(samples,w,f);
    bool rain=h.room==1;
    Scene scene(faces,rain);
    vector<uint8_t> out(w*w*3,0);
    const int count=rain||h.room>=3?256:128;
    int filled=0;
    #pragma omp parallel for schedule(dynamic,128) reduction(+:filled)
    for(int i=0;i<w*w;i++){
        auto s=samples[i];
        if(s.error>=4)continue;
        filled++;
        float angle=fract((i%w)*.06711056f+(i/w)*.00583715f);
        Light light=gather(scene,s.p,s.n,count,rain,angle);
        if(rain){
            // The broad Cycles wash sits below the paper light. Suppress
            // this proxy on the solid caps, especially the downward face.
            V q=s.p-lampCentre(s.p);
            if(max(abs(q.x),abs(q.z))<.165f&&abs(abs(q.y)-.29f)<.033f){
                light.sky*=s.n.y<-.9f?.44f:.74f;
                light.lamp*=.52f;
            }
        }
        if(h.room>=3){
            // Procedural walls are two-sided, with arbitrary triangle winding.
            Light back=gather(scene,s.p,s.n*(-1),count,false,angle);
            light.sky=max(light.sky,back.sky);
        }
        out[i*3]=roundf(63*sat(light.sky))*4;
        out[i*3+1]=rain?roundf(63*sqrtf(sat(light.lamp)))*4:out[i*3];
        out[i*3+2]=out[i*3];
    }
    ofstream file(string(argv[1])+".rgb",ios::binary);
    file.write((const char*)out.data(),out.size());
    cout<<argv[1]<<" "<<filled<<" shaded texels"<<endl;
    return file?0:1;
}
