const {contextBridge,ipcRenderer}=require('electron');
if(location.pathname.endsWith('/panel.html')){
  contextBridge.exposeInMainWorld('dragPanel',phase=>ipcRenderer.send('panel-drag',phase));
  contextBridge.exposeInMainWorld('receivePanel',fn=>{
    ipcRenderer.on('panel',(_event,p)=>fn(p.content,p.w,p.h,p.edit));
    ipcRenderer.send('panel-ready');
  });
}else{
  contextBridge.exposeInMainWorld('bridge',text=>ipcRenderer.send('helper',text));
  contextBridge.exposeInMainWorld('onHelperMessage',fn=>{
    ipcRenderer.on('update',(_event,kind,payload)=>fn(kind,payload));
  });
}
