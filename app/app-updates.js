(function(){
  'use strict';
  function status(message){const field=document.getElementById('apkUpdateStatus');if(field)field.textContent=String(message||'')}
  function render(){
    if(window.state.currentApp!=='settings'||typeof window.QingliAndroid?.checkForUpdates!=='function'||document.getElementById('apkUpdateSettings'))return;
    const root=document.getElementById('settingsContent');if(!root)return;
    const panel=document.createElement('section');panel.id='apkUpdateSettings';panel.className='card blue';
    const title=document.createElement('div');title.className='title';title.textContent='应用更新';
    const version=document.createElement('p');version.textContent='当前安装版本：'+window.QingliAndroid.getAppVersion();
    const message=document.createElement('p');message.id='apkUpdateStatus';message.setAttribute('role','status');message.textContent=window.QingliAndroid.getUpdateStatus();
    const controls=document.createElement('div');controls.className='btns';
    for(const [label,method]of [['检查更新','checkForUpdates'],['获取更新','getUpdate']]){const button=document.createElement('button');button.type='button';button.className='action';button.textContent=label;button.onclick=()=>window.QingliAndroid[method]();controls.append(button)}
    const hint=document.createElement('p');hint.className='small';hint.textContent='进入应用后会检查新版本，由你选择是否下载。安装通过安卓系统确认，保留本机资料。';
    panel.append(title,version,message,controls,hint);root.prepend(panel);
  }
  window.qingliAppUpdates={render,status};
})();
