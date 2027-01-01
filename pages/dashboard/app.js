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
  $("openPrefs").disabled = busy || !!dirty || !snapshot?.writable;
  $("openPrefs").title = dirty ? "请先保存或撤销常用设置" : "包含私聊映射和词库，请注意隐私";
  for (const b of $("settings").querySelectorAll(".actions button")) b.disabled = busy || !dirty || !snapshot?.writable;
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
  if (!data.writable) warnings.push("当前宿主没有提供可写配置，请检查插件版本与权限。");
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
const categories = [
  ["转述目标", "target_group_ids auto_detect_groups detect_group_ids user_target_rules group_target_rules"],
  ["开启与退出", "enabled start_keywords stop_keywords enable_group_mode private_whitelist auto_anon_private silent_when_off session_timeout_min"],
  ["消息与回执", "relay_format show_time relay_prefix relay_suffix ack_on_relay notify_group_on_start max_msg_len allow_image_relay max_images"],
  ["匿名昵称", "nicknames nicknames_file anon_name_prefix"],
  ["审查与替换", "review_enabled review_words review_words_file censor_enabled censor_mask bad_words bad_words_file"],
  ["管理员", "admin_commands_enabled mute_default_min"]
];
const prefs = $("prefs"), pending = new Map();
function track(key, value, original) {
  discard=false;
  if (value === original) pending.delete(key);
  else pending.set(key,value);
  $("prefNote").textContent = pending.size ? pending.size + " 项待保存" : "只保存修改过的项目";
  $("prefSave").disabled = !pending.size;
}
function prefRow(key, spec) {
  const row = document.createElement("label");
  row.dataset.key = key;
  const title = element("span",spec.label);
  row.append(title);
  const input = document.createElement(spec.kind==="string" ? "textarea" : "input");
  input.name = key;
  if (spec.kind === "file") {
    input.type="file";input.accept=".txt,text/plain";
    title.append(element("small","已配置 " + spec.value + " 个文件。选取 TXT 替换，最多 512 KB。" +
      (spec.override ? " 聊天上传的词库优先，当前本项被覆盖。" : "")));
    const remove=element("button","移除文件");
    remove.type="button"; remove.hidden=!spec.value;
    remove.onclick=()=>{
      input.value="";
      const undo=pending.get(key)===null;
      track(key,undo?undefined:null,undefined);
      remove.textContent=undo?"移除文件":"撤销移除";
    };
    input.onchange=()=>{
      track(key,input.files[0],undefined);
      remove.textContent="移除文件";
    };
    row.append(input,remove);
    return row;
  }
  if (spec.tip) title.append(element("small",spec.tip));
  const read=()=>spec.kind==="int"?input.valueAsNumber:spec.kind==="bool"?input.checked:input.value;
  if (spec.kind==="bool") {input.type="checkbox";input.checked=spec.value}
  else {
    if (spec.kind==="int") input.type="number";
    else input.rows=String(spec.value||"").length>60?4:2;
    input.value=spec.value??"";
  }
  const original=read();
  input.oninput=()=>track(key,read(),original);
  row.append(input);
  return row;
}
function setupPrefs(fields) {
  const groups=categories.map(([title,keys])=>[title,keys.split(" ").filter(k=>fields[k])]);
  const extra=Object.keys(fields).filter(k=>!groups.some(([,keys])=>keys.includes(k)));
  if(extra.length)groups.push(["其他",extra]);
  $("prefList").replaceChildren(...groups.filter(([,keys])=>keys.length).map(([title,keys],i)=>{
    const d=document.createElement("details");d.open=!i;
    d.append(element("summary",title+"  ·  "+keys.length),...keys.map(k=>prefRow(k,fields[k])));
    return d;
  }));
  $("prefFind").oninput=()=>{
    const query=$("prefFind").value.trim().toLowerCase();
    let count=0;
    [...$("prefList").children].forEach((d,i)=>{
      const rows=[...d.querySelectorAll("label")];
      rows.forEach(r=>r.hidden=!(r.dataset.key+" "+r.textContent+" "+d.firstChild.textContent).toLowerCase().includes(query));
      d.hidden=rows.every(r=>r.hidden);
      d.open=query?!d.hidden:!i;
      count+=rows.filter(r=>!r.hidden).length;
    });
    $("prefNote").textContent=query?"匹配 "+count+" 项":pending.size+" 项待保存";
  };
}
$("openPrefs").onclick=async()=>{
  if(busy||!snapshot?.writable)return;
  busy=true;controls();
  try{
    const result=await api.apiGet("settings",{});
    if(!result?.fields)throw Error("未读取到完整设置，请确认已更新树洞。");
    setupPrefs(result.fields);
    $("prefNote").textContent="只保存修改过的项目";
    prefs.showModal();
  }catch(e){$("feedback").textContent=e.message}
  finally{busy=false;controls()}
};
$("prefExit").onclick=()=>prefs.requestClose ? prefs.requestClose() : prefs.dispatchEvent(new Event("cancel",{cancelable:true})) && prefs.close();
let discard=false;
$("prefForm").addEventListener("input",()=>{discard=false});
prefs.oncancel=e=>{
  if(busy){e.preventDefault();return}
  if(pending.size&&!discard){
    e.preventDefault();discard=true;
    $("prefNote").textContent="还有未保存的修改，再按一次关闭将放弃修改。";
  }
};
prefs.onclose=()=>{
  discard=false;pending.clear();$("prefList").replaceChildren();$("prefFind").value="";
  $("prefSave").disabled=true;
};
async function wordFile(file){
  if(!/\.txt$/i.test(file.name)||file.size>524288)throw Error("请选择不超过 512 KB 的 TXT 文件");
  const bytes=await file.arrayBuffer();
  for(const enc of ["utf-8","gb18030"]){
    try{return {text:new TextDecoder(enc,{fatal:true}).decode(bytes)}}catch{}
  }
  throw Error("请使用 UTF-8 或 GB18030 编码");
}
$("prefForm").onsubmit=async e=>{
  e.preventDefault();
  if(busy||!pending.size)return;
  busy=true;$("prefSave").disabled=true;$("prefExit").disabled=true;$("prefList").inert=true;
  $("prefNote").textContent="正在保存…";
  try{
    const patch={};
    for(const [k,value] of pending)patch[k]=value instanceof File?await wordFile(value):value;
    const result=await api.apiPost("settings",patch);
    if(!result?.config)throw Error("保存失败，请重试");
    render(result);prefs.close();
    $("feedback").textContent="全部设置已保存。 "+$("feedback").textContent;
  }catch(err){$("prefNote").textContent=err.message||"保存失败，请重试"}
  finally{busy=false;$("prefList").inert=false;$("prefExit").disabled=false;$("prefSave").disabled=!pending.size;controls()}
};
$("fields").addEventListener("input", controls);
$("reload").onclick = () => request();
$("settings").onsubmit = e => { e.preventDefault(); request(true); };
$("settings").onreset = e => { e.preventDefault(); render(snapshot); controls(); };
request();
