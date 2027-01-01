(() => {
 const scenes = [
  [
    "匿名转述",
    "今天终于把那封信寄出去了。",
    "青梨　·　今天终于把那封信寄出去了。",
    "私聊内容由机器人重新发送，群里显示本群昵称。"
  ],
  [
    "收到图片",
    "发送一张照片",
    "图片转述已关闭",
    "示例中只允许文字。开启图片转述前请检查图片里的个人信息。"
  ],
  [
    "匿名隔离",
    "记住这次倾诉",
    "不写入忆核",
    "匿名会话优先。微光和自进化也跳过这条消息。"
  ]
];
 const guide = document.querySelector(".walkthrough");
 const buttons = [...guide.querySelectorAll(".paths button")];
 function change(idx) {
   buttons.forEach((button,j)=>button.setAttribute("aria-pressed",String(j===idx)));
   const [,incoming,outgoing,reason] = scenes[idx];
   guide.querySelector(".incoming").textContent=incoming;
   guide.querySelector(".outgoing").textContent=outgoing;
   guide.querySelector(".reason").textContent=reason;
   if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
     guide.querySelector(".exchange").animate?.([{opacity:.4,transform:"translateY(4px)"},{opacity:1,transform:"none"}],{duration:240});
 }
 buttons.forEach((button,j)=>button.onclick=()=>change(j));
 change(0);
 const cover = document.querySelector(".signal, .hero");
 cover.onpointermove = e => {
   const box=cover.getBoundingClientRect();
   cover.style.setProperty("--drift", ((e.clientX-box.left)/box.width-.5)*18+"px");
 };
 cover.onpointerleave = ()=>cover.style.setProperty("--drift","0px");

 const tour=document.getElementById("tour");
 const guideBtn=document.getElementById("runGuide");
 guideBtn.onclick=()=>{
   tour.hidden=!tour.hidden;
   guideBtn.setAttribute("aria-expanded", String(!tour.hidden));
   guideBtn.textContent=tour.hidden?"试一试　↗":"收起演示　↑";
 };
 const read = selector=>document.querySelector(selector)?.textContent.trim()||"";
 function measure(){
  const n=read("#metrics strong"), status=read("#status");
  return n?["匿名转述"+status, n+" 个活跃会话　·　"+read("#metrics>div:nth-child(2) strong")+" 个禁言中"]:null;
 }
 function refresh(){
   const values=measure();
   if(!values)return;
   document.querySelector("#liveTitle").textContent=values[0];
   document.querySelector("#liveNote").textContent=values[1];
 }
 const host=document.querySelector("#metrics");
 if(host)new MutationObserver(refresh).observe(host,{childList:true,subtree:true,characterData:true});
 refresh();
})();
