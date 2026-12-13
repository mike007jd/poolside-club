// 外观开关。整个界面层只有三样东西随外观变：颜色（界面根节点上的一个类名，换一组 CSS 变量，见 screens.css 末尾）、
// 入口图标组（icons.js 按语义名解析）、主界面的场馆选择器（lobby.js）。其余样式两种外观共用。
//   base  定稿：荧光黄绿、线形字形、照片瓦片
//   v2    备选：暖金加深青蓝、徽章体图标、圆徽章场馆
// 换默认外观只改 DEFAULT 这一个值。setLook 要在 createUI 之前调用。
const LOOKS={
  base:{cls:'',icons:'line',venues:'photo'},
  v2:{cls:'look-v2',icons:'badge',venues:'pin'}
};
const DEFAULT='base';
export const look={name:DEFAULT,...LOOKS[DEFAULT]};
export function setLook(name){
  const k=LOOKS[name]?name:DEFAULT;
  Object.assign(look,LOOKS[k],{name:k});
}
