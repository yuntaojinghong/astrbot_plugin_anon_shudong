const dialog = document.querySelector("dialog");
document.querySelector("#zoom").onclick = () => {
  if (dialog.showModal) dialog.showModal();
  else location.href = "panel.png";
};
document.querySelector("#close").onclick = () => dialog.close();
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
document.querySelector("#copy").onclick = async e => {
  const code = document.querySelector("code");
  const button = e.currentTarget;
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = "已复制";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    button.textContent = "请手动复制";
  }
  setTimeout(() => { button.textContent = "复制地址"; }, 2500);
};
// 保留旧版说明页的章节链接。
if (["#why","#feat","#demo","#config","#flow","#faq","#privacy","#support","#linkage","#center","#ecosystem","#commands","#how"].includes(location.hash))
  location.replace("guide.html" + location.hash);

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
})();
