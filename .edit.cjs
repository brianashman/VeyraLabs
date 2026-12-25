const fs=require('fs')
global.edit=(f,pairs)=>{let s=fs.readFileSync(f,'utf8');const crlf=s.includes('\r\n');s=s.replace(/\r\n/g,'\n');for(const [a,b] of pairs){if(!s.includes(a))throw new Error(f+': missing '+a);s=s.replace(a,()=>b)};fs.writeFileSync(f,crlf?s.replace(/\n/g,'\r\n'):s)}
