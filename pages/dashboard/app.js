const $ = id => document.getElementById(id);
const api = window.AstrBotPluginPage;
const options = [
  ["enabled","匿名转述","关闭后本插件停止处理匿名消息"],
  ["allow_image_relay","允许图片","图片内容不会经过文字审查"],
  ["censor_enabled","替换屏蔽词","将命中词语替换为掩码"],
  ["review_enabled","拦截敏感内容","命中审查词时拒绝转述"],
  ["ack_on_relay","发送转述回执","成功后告知倾诉者"],
  ["session_timeout_min","空闲到期（分钟）","0 表示不自动结束",0,525600],
  ["max_msg_len","每段字数上限","超出上限会拆分发送",1,10000],
];
let snapshot, busy = false;
function element(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}
function changes() {
  const diff = {};
  for (const [key] of options) {
    const input = $(key);
    const value = input.type === "checkbox" ? input.checked : input.valueAsNumber;
    if (value !== snapshot.config[key]) diff[key] = value;
  }
  return diff;
}
function controls() {
  const dirty = snapshot && Object.keys(changes()).length;
  $("saved").textContent = dirty ? dirty + " 项未保存" : "";
  $("fields").disabled = busy || !snapshot?.writable;
  $("reload").disabled = busy || !!dirty;
  for (const b of $("settings").querySelectorAll("button")) b.disabled = busy || !dirty || !snapshot?.writable;
}
function render(data) {
  snapshot = data;
  $("version").textContent = "v" + data.version;
  $("status").textContent = !data.healthy ? "存储异常" : data.config.enabled ? "已开启" : "已关闭";
  $("example").textContent = data.preview;
  $("metrics").replaceChildren(...[["活跃会话",data.sessions],["禁言中",data.muted],["永久禁用",data.banned],["旧名单待核对",data.unresolved]].map(([name,value])=>{
    const block = element("div",name);
    block.append(element("strong",data.healthy ? value : "—"));
    return block;
  }));
  $("route").replaceChildren(...["指定用户映射 · " + data.user_rules + " 条","自动识别所在群 · " + (data.auto ? "开启" : "关闭"),"统一兜底目标 · " + data.targets + " 个群"].map(t=>element("li",t)));
  $("groups").textContent = "群聊转述另有 " + data.group_rules + " 条群映射规则。";
  const warnings = [];
  if (!data.healthy) warnings.push("存储异常，请检查日志再刷新。");
  if (!data.writable) warnings.push("当前宿主仅支持查看，请在插件配置中修改。");
  if (data.unresolved) warnings.push("旧名单存在无法唯一定位的昵称，需管理员按群核对。");
  if (!data.auto && !data.targets && !data.user_rules) warnings.push("未配置私聊目标，匿名消息无法送达。");
  $("checks").replaceChildren(...[["审查",data.review_words,data.config.review_enabled],["替换",data.bad_words,data.config.censor_enabled]].map(([name,n,on])=>
    element("p",name + "词库 · " + (on ? n ? n + " 条" : "词库为空" : "已关闭"))));
  $("feedback").textContent = warnings.join(" ");
  $("feedback").classList.toggle("warn",!!warnings.length);
  $("fields").replaceChildren();
  for (const [key,name,desc,min,max] of options) {
    const row = document.createElement("label");
    const label = element("span",name);
    label.append(element("small",desc));
    const input = document.createElement("input");
    input.id = key;
    if (min == null) {
      input.type = "checkbox";
      input.checked = data.config[key];
    } else {
      Object.assign(input,{type:"number",min,max,value:data.config[key],required:true});
    }
    row.append(label,input);
    $("fields").append(row);
  }
}
async function request(write = false) {
  if (busy) return;
  busy = true;
  controls();
  try {
    if (!api) throw new Error("请从支持插件页面的 AstrBot 控制台打开本页。");
    await api.ready?.();
    const data = await (write ? api.apiPost("panel",changes()) : api.apiGet("panel",{}));
    if (!data?.config) throw new Error("读取设置失败，请检查插件版本。");
    render(data);
    if (write) $("feedback").textContent = "已保存。 " + $("feedback").textContent;
  } catch (error) {
    $("feedback").classList.add("warn");
    $("feedback").textContent = error.message || "连接失败，请重试";
  } finally {
    busy = false;
    controls();
  }
}
$("fields").addEventListener("input", controls);
$("reload").onclick = () => request();
$("settings").onsubmit = e => { e.preventDefault(); request(true); };
$("settings").onreset = e => { e.preventDefault(); render(snapshot); controls(); };
request();
