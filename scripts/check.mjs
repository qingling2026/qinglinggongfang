import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
if(!fs.statSync(path.join(root,'app/announcement.css')).isFile())throw Error('Missing announcement stylesheet');
if(!fs.statSync(path.join(root,'app/regex-preview.js')).isFile())throw Error('Missing card preview module');
for(const filename of ['compatibility.js','worldbook-import.js','generator-options.js','novel-extraction.js','story-map-catalog.js','map-workspace.js','app-updates.js','model-connection.js','settings-workspace.js','novel-database.js']){
    const result=spawnSync(process.execPath,['--check',path.join(root,'app',filename)],{encoding:'utf8'});
    if(result.status!==0)throw Error(result.stderr||'Invalid startup module: '+filename);
}
const previewSyntax=spawnSync(process.execPath,['--check',path.join(root,'app/regex-preview.js')],{encoding:'utf8'});if(previewSyntax.status!==0)throw Error(previewSyntax.stderr);
for(const name of [manifest.js,manifest.css,'bridge.js','storage.js','generation.js','tavern-context.js','tavern-service.js','tavern-projects.js','workshop-controller.js','workshop-ui.js','workshop.css','app/index.html','app/styles.css','app/tavern-export.js','app/library-search.js','app/card-data.js','app/project-state.js','app/card-library.js','app/style-workspace.js','app/text-response.js','app/generator-runtime.js','app/project-workbench.js','app/tutorials.js','app/assistant-guide.js',...Array.from({length:11},(_,i)=>'app/tutorials/step-'+String(i+1).padStart(2,'0')+'.jpg')]){
    if(!name||!fs.statSync(path.join(root,name)).isFile())throw Error('Missing extension file: '+name);
    if(/\.(?:js|mjs)$/.test(name)){
        const result=spawnSync(process.execPath,['--check',path.join(root,name)],{encoding:'utf8'});
        if(result.status!==0)throw Error(result.stderr||'Invalid JavaScript: '+name);
    }
}
const html=fs.readFileSync(path.join(root,'app/index.html'),'utf8');
let scripts=0;
for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)){
    new vm.Script(match[1],{filename:'app/index.html-script-'+(++scripts)});
}
if(!html.includes('../storage.js?v=')||!html.includes('../bridge.js?v='))throw Error('Missing versioned extension bridge');
if(html.includes("navigator.serviceWorker.register('./service-worker.js')"))throw Error('Unexpected PWA registration');
console.log('Extension manifest, JavaScript and '+scripts+' app script tags passed');
