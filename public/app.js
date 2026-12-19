// The page: draws what rules.js works out and sends changes through api.js.
import { CLUBS, CRESTS } from './clubs.js';
import { Api } from './api.js';
import { RULES, buildTeams, derive, name, price, squadStars, gamesBefore, mustPlay, mustSell, draftNow, rowsOf, rowDoc, rebase, same, checkMatchday,
  checkTransfer, transfersClosed, undoTransferProblem, canUndoPick, picker, playerIndex, slugify, fs, pad } from './rules.js';

var FC26={url:'/fc26/',st:[{W:22,D:9,L:35,GF:249,GA:276},{W:35,D:9,L:22,GF:276,GA:249}],md:[5,6]};
var api=new Api(changed);
var S={teams:{},D:null,log:null,
 ui:{tab:'overview',md:null,edit:false,draft:null,tf:{pi:0,out:'',inn:'',nu:'',ns:'4',note:''},login:{who:'',err:'',busy:false},filter:'all',sort:{k:'ppg',d:-1},open:{},del:null,busy:false,q:'',tier:'all',dp:'',px:{t:'',s:''}}};
var TABS=[['overview','Overview'],['matchdays','Matchdays'],['transfers','Transfers'],['teams','Teams'],['stats','Stats']];
/** Clubs that must play the coming matchday and are not in its saved lineup yet. */
function toPlay(D,i){var g=D.mdMap[D.window];return mustPlay(D,i,D.window).filter(function(s){return !g||!g.rows.some(function(m){return m.f[i]===s;});});}
function ovr(s){return S.teams[s]&&+S.teams[s].ovr||0;}
function soldFor(D,t){return price(D,D.ownedAt(playerIndex(t.player),t.window-1),t.out);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function tl(s){var nm=tn(s),u=CRESTS.has(s)?'/crests/'+s+'.png':'';return '<span class="tl">'+(u?'<img class="crest" src="'+u+'" alt="" width="18" height="18" loading="lazy">':'<span class="crest mono" aria-hidden="true">'+esc(nm.normalize('NFD').replace(/[^A-Za-z]/g,'').slice(0,2))+'</span>')+esc(nm)+'</span>';}
function tn(s){return S.teams[s]?S.teams[s].name:(s||'—');}
var STAR='<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8L2.2 9.3l6.9-.8z"/></svg>';
function rt(n){var v=Math.round(n*2)/2,h='';for(var i=1;i<=5;i++){h+='<i class="'+(v>=i?'f':v>=i-.5?'h':'e')+'">'+STAR+(v<i&&v>=i-.5?'<b>'+STAR+'</b>':'')+'</i>';}return '<span class="rt" role="img" aria-label="'+fs(n)+' stars" title="'+fs(n)+' stars">'+h+'</span>';}
function ts_(s){return S.teams[s]?+S.teams[s].stars||0:0;}
function dot(i){return '<i class="dot p'+i+'"></i>';}
function pill(r){return '<span class="res '+r+'" title="'+({W:'Win',D:'Draw',L:'Loss'}[r])+'">'+r+'</span>';}
function ppg(x){return x.P?(((3*x.W+x.D)/x.P)).toFixed(2):'—';}
function sgn(n){return n>0?'+'+n:String(n);}
function flash(m){var t=document.getElementById('toast');t.textContent=m;t.style.display='block';clearTimeout(flash.t);flash.t=setTimeout(function(){t.style.display='none';},3800);}

function mustSellHtml(D){if(D.champ!=null||!D.draftDone)return '';var c=D.c,sell=[],play=[],md=D.window;
  function grp(i,arr){return arr.length?'<span class="ng"><b>'+esc(D.P[i].name)+':</b> '+arr.map(tl).join(' · ')+'</span>':'';}
  var sl=[[],[]],pl=[[],[]];
  [0,1].forEach(function(i){sl[i]=mustSell(D,i);pl[i]=toPlay(D,i);});
  var S1=[grp(0,sl[0]),grp(1,sl[1])].filter(Boolean),P1=[grp(0,pl[0]),grp(1,pl[1])].filter(Boolean);
  var h='';
  if(S1.length)h+='<p class="banner" style="margin:0"><b>Must be sold before matchday '+md+'</b> (played '+c.maxGames+' games): '+S1.join(' &nbsp; ')+'</p>';
  if(P1.length)h+='<p class="banner" style="margin:0"><b>Must play in matchday '+md+'</b> (missed the last '+c.maxIdle+' matchdays): '+P1.join(' &nbsp; ')+'</p>';
  return h?'<div style="display:grid;gap:8px">'+h+'</div>':'';}

/* ---------- views ---------- */
function formHtml(arr,n){return '<span class="form">'+arr.slice(-n).map(pill).join('')+'</span>';}
function vOverview(D){
  if(!D.draftDone)return vDraft(D);
  var a=D.st[0],b=D.st[1],pa=3*a.W+a.D,pb=3*b.W+b.D,P=D.P,T=D.c.target;
  var lead=pa===pb?'Level on points':(P[pa>pb?0:1].name+' leads by '+Math.abs(pa-pb)+' pts');
  var df=Math.abs(D.mdw[0]-D.mdw[1]);
  var lead2=df===0?'Level on matchdays':(P[D.mdw[0]>D.mdw[1]?0:1].name+' leads by '+df+' matchday'+(df>1?'s':''));
  var need=D.champ!=null?'Season over':P.map(function(p,i){return p.name+' needs '+(T-D.mdw[i]);}).join(' · ');
  function pips(i){var h='';for(var k=1;k<=T;k++)h+='<i class="pip'+(k<=D.mdw[i]?' on p'+i:'')+'"></i>';return '<span class="pips" aria-label="'+D.mdw[i]+' of '+T+'">'+h+'</span>';}
  var strip=D.mds.filter(function(g){return g.complete;}).map(function(g){var w=g.winner;return '<span class="mdc '+(w<0?'lv':'w'+w)+'" data-tip="Matchday '+g.md+': '+(w<0?'level':esc(P[w].name)+' won')+'">'+g.md+'</span>';}).join('');
  var h=(D.champ!=null?'<p class="banner champ"><b>'+esc(P[D.champ].name)+' is the FC27 champion.</b> First to '+T+' matchdays, clinched on matchday '+D.champMd+'.</p>':'')+mustSellHtml(D)+'<section class="board" aria-label="Scoreboard">'+
   '<div class="bh"><span class="nm s0">'+dot(0)+esc(P[0].name)+'</span><span class="gm">'+D.scoredGames.length+' games · '+D.mds.length+' matchdays</span><span class="nm s1">'+esc(P[1].name)+dot(1)+'</span></div>'+
   '<div class="br"><b class="n s0">'+D.mdw[0]+'</b><div class="lab"><span class="k">Matchdays won</span><span class="lead">'+esc(lead2)+(D.mdt?' ('+D.mdt+' level)':'')+'</span><span class="sm">First to '+T+' · '+esc(need)+'</span></div><b class="n s1">'+D.mdw[1]+'</b></div>'+
   '<div class="pipsrow">'+pips(0)+pips(1)+'</div>'+
   '<div class="br md"><b class="n s0 sm2">'+pa+'</b><div class="lab"><span class="k">Points</span><span class="lead">'+esc(lead)+'</span><span class="sm">3 for a win, 1 for a draw</span></div><b class="n s1 sm2">'+pb+'</b></div>'+
   '<div class="mdstrip" aria-label="Matchday winners">'+strip+'</div>'+
   '<div class="bf"><span>'+a.W+'W '+a.D+'D '+a.L+'L · '+a.GF+'–'+a.GA+' goals</span><span>'+b.W+'W '+b.D+'D '+b.L+'L · '+b.GF+'–'+b.GA+' goals</span></div></section>';
  if(!D.ms.length)h='<section class="panel"><h2>The draft is done</h2><p style="margin:6px 0 0">Next: <a href="#matchdays">enter the lineups for matchday 1</a>.</p>'+undoPickHtml(D)+'</section>'+h;
  h+='<div class="grid2">'+[0,1].map(function(i){return rosterPanel(D,i);}).join('')+'</div>';
  var last=D.mds.filter(function(g){return g.scored>0;}).pop();
  if(last){h+='<section><div class="sec-h"><h2>Matchday '+last.md+' results</h2><a href="#matchdays" class="sub">All matchdays →</a></div><div class="panel">'+scoreLines(D,last)+mdSummary(D,last)+'</div></section>';}
  return h;
}
function match(s){var q=S.ui.q.trim().toLowerCase(),t=S.ui.tier;return (!q||tn(s).toLowerCase().indexOf(q)>=0)&&(t==='all'||String(ts_(s))===t);}
function applyPool(){var el=document.getElementById('pool');if(!el)return;var n=0;el.querySelectorAll('button[data-t]').forEach(function(b){var v=match(b.dataset.t);b.hidden=!v;if(v)n++;});var c=document.getElementById('pool-n');if(c)c.textContent=n?n+' clubs':'No clubs match.';}
function poolHtml(o){
  var list=Object.keys(S.teams).filter(function(s){return !(o.hide&&o.hide.has(s));}).sort(function(a,b){return ts_(b)-ts_(a)||ovr(b)-ovr(a)||tn(a).localeCompare(tn(b));});
  var n=0,h='<div class="poolbar"><input class="search" id="q" type="search" data-bind="q" placeholder="Search clubs" value="'+esc(S.ui.q)+'" aria-label="Search clubs" autocomplete="off">'+
   '<div class="chips" role="group" aria-label="Stars">'+['all','5','4.5','4','3.5'].map(function(t){return '<button class="chip" data-act="tier" data-t="'+t+'" aria-pressed="'+(S.ui.tier===t)+'">'+(t==='all'?'All':t+' ★')+'</button>';}).join('')+'</div></div>';
  h+='<div class="mk" id="pool">'+list.map(function(s){var d=o.dis(s),v=match(s),tm=S.teams[s]||{};if(v)n++;
    return '<button data-act="'+o.act+'" data-t="'+esc(s)+'" aria-pressed="'+(o.sel===s)+'"'+(d?' disabled':'')+(v?'':' hidden')+'>'+(o.dotf?o.dotf(s):'')+'<span>'+tl(s)+'</span>'+rt(ts_(s))+(tm.ovr?'<span class="ov" title="Overall '+tm.ovr+', attack '+tm.att+'">'+tm.ovr+'</span>':'')+'</button>';}).join('')+'</div>';
  return h+'<p class="sub" id="pool-n" style="margin:10px 0 0">'+(n?n+' clubs':'No clubs match.')+'</p>';
}
function undoPickHtml(D){if(!canUndoPick(D))return '';var lp=D.picks[D.picks.length-1];
  return '<p style="margin:12px 0 0"><button class="btn ghost sm" data-act="dr-undo">'+(S.ui.del==='draft'?'Sure? Undo pick '+lp.n+' ('+esc(tn(lp.team))+')':'Undo last pick')+'</button></p>';}
function vDraft(D){
  var c=D.c,P=D.P,cur=draftNow(D),ui=S.ui,taken=new Set(D.picks.map(function(p){return p.team;}));
  var h='<section class="panel"><div class="sec-h"><h2>FC27 draft</h2><span class="sub num">Pick '+cur.n+' of '+(2*c.draftSize)+' · snake order, '+esc(P[0].name)+' first</span></div>';
  h+='<p class="turn">'+dot(cur.pi)+esc(P[cur.pi].name)+' to pick</p>';
  h+='<p class="sub num" style="margin:0 0 14px">Up to '+fs(cur.max)+' stars on this pick: '+fs(c.budget-cur.used)+' left for '+cur.left+' club'+(cur.left>1?'s':'')+', keeping '+fs(cur.minP)+' stars (the cheapest club) for each one still to come.</p>';
  h+='<div class="dorder" aria-label="Pick order">';
  for(var n=1;n<=2*c.draftSize;n++){var pi=[0,1,1,0][(n-1)%4],p=D.picks[n-1];h+='<span class="dpk p'+pi+(p?' done':'')+(n===cur.n?' now':'')+'" data-tip="Pick '+n+' · '+esc(P[pi].name)+(p?': '+esc(tn(p.team))+' ('+fs(p.price)+' stars)':'')+'">'+n+'</span>';}
  h+='</div>';
  if(ui.dp){var pr=ts_(ui.dp),ok=pr<=cur.max+1e-9&&!taken.has(ui.dp);
    h+='<div class="pickbar"><span>Draft '+tl(ui.dp)+' '+rt(pr)+' for '+dot(cur.pi)+esc(P[cur.pi].name)+'</span><span style="display:flex;gap:8px"><button class="btn" data-act="dr-go"'+(ok&&!ui.busy?'':' disabled')+'>Confirm pick</button><button class="btn ghost" data-act="dr-clear">Cancel</button></span></div>';}
  h+=undoPickHtml(D);
    h+='</section>';
  h+='<div class="grid2">'+[0,1].map(function(i){var ps=D.dsq[i],used=0;ps.forEach(function(p){used+=+p.price||0;});
    return '<section class="panel"><div class="sec-h"><h3>'+dot(i)+esc(P[i].name)+'</h3><span class="sub num">'+ps.length+' of '+c.draftSize+' · '+fs(used)+' / '+c.budget+' stars</span></div>'+
     '<div class="bar" aria-hidden="true"><i class="p'+i+'" style="width:'+Math.min(100,used/c.budget*100)+'%"></i></div>'+
     (ps.length?'<div class="tw"><table><thead><tr><th>#</th><th>Club</th><th class="r">Stars</th><th class="r">OVR</th></tr></thead><tbody>'+ps.map(function(p){return '<tr><td class="num sub">'+p.n+'</td><td>'+tl(p.team)+'</td><td class="r">'+rt(p.price)+'</td><td class="r num">'+(ovr(p.team)||'')+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="sub">No picks yet.</p>')+'</section>';}).join('')+'</div>';
  h+='<section><div class="sec-h"><h2>Club pool</h2><span class="sub">Tap a club to pick it · number = team overall</span></div><div class="panel">'+
    poolHtml({act:'dr-pick',sel:ui.dp,hide:taken,dis:function(s){return ts_(s)>cur.max+1e-9;}})+'</div></section>';
  return h;
}
function rosterPanel(D,i){
  var c=D.c,own=D.ownedAt(i,Infinity),used=squadStars(D,own),pct=Math.min(100,used/c.budget*100);
  var rows=[...own].map(function(s){var x=D.ts[i+'|'+s]||{P:0,W:0,D:0,L:0,GF:0,GA:0,form:[]};return {s:s,x:x};}).sort(function(a,b){return price(D,own,b.s)-price(D,own,a.s)||tn(a.s).localeCompare(tn(b.s));});
  return '<section class="panel"><div class="sec-h"><h3>'+dot(i)+esc(D.P[i].name)+'’s squad</h3><span class="sub num">'+fs(used)+' / '+c.budget+' stars · '+fs(c.budget-used)+' spare</span></div>'+
   '<div class="bar" role="img" aria-label="Star budget used"><i class="p'+i+(used>c.budget?' over':'')+'" style="width:'+pct+'%"></i></div>'+
   '<div class="tw"><table><thead><tr><th>Team</th><th class="r">Paid</th><th class="r">P</th><th>Form</th><th></th></tr></thead><tbody>'+
   rows.map(function(r){var ok=r.x.P>=c.minGames;return '<tr><td>'+tl(r.s)+'</td><td class="r">'+rt(price(D,own,r.s))+'</td><td class="r">'+r.x.P+'</td><td>'+(r.x.form.length?formHtml(r.x.form,5):'<span class="sub">—</span>')+'</td><td class="r">'+(toPlay(D,i).indexOf(r.s)>=0?'<span class="tag jk" style="margin-right:4px">must play</span>':'')+(c.maxGames&&r.x.P>=c.maxGames?'<span class="tag no">must sell</span>':ok?'<span class="tag ok">can sell</span>':'<span class="tag">'+(c.minGames-r.x.P)+' more game'+(c.minGames-r.x.P>1?'s':'')+'</span>')+'</td></tr>';}).join('')+
   '</tbody></table></div></section>';
}
function scoreLines(D,g){
  return g.rows.map(function(m){
    var sc=m.scored;
    function side(i){var j=m.j&&m.j[i];return '<span class="tm'+(i?' r':'')+'">'+(i?'':dot(i))+(j?'<span class="tag jk" title="Joker replaced '+esc(tn(m.s[i]))+'">J</span>':'')+'<span class="t">'+tl(m.f[i])+'</span>'+(i?dot(i):'')+'</span>';}
    return '<div class="line"><span class="sl num">#'+m.slot+'</span>'+side(0)+'<span class="score">'+(sc?m.g[0]+' – '+m.g[1]:'v')+'</span>'+side(1)+'</div>';
  }).join('');
}
function mdSummary(D,g){
  var w=g.winner;
  return '<p class="sub num" style="margin:10px 0 0">'+esc(D.P[0].name)+' '+g.w[0]+'W · '+g.d+'D · '+g.w[1]+'W '+esc(D.P[1].name)+' · goals '+g.gf[0]+'–'+g.gf[1]+(g.complete?' · <b style="color:var(--ink)">'+(w<0?'Matchday level':esc(D.P[w].name)+' wins the matchday')+'</b>':' · in progress ('+g.scored+'/'+D.slots+' played)')+'</p>';
}

/* matchday editor */
function editStatus(D){
  var v=checkMatchday(D,S.ui.draft);
  return v.errs.map(function(e){return '<p class="msg err">'+esc(e)+'</p>';}).join('')+v.warns.map(function(e){return '<p class="msg warn">! '+esc(e)+'</p>';}).join('')+(v.errs.length?'':'<p class="msg ok">Lineups are valid.</p>');
}
function teamOpts(D,i,md,sel,taken,empty){
  var own=D.ownedAt(i,md),arr=[...own];if(sel&&!own.has(sel))arr.push(sel);
  arr.sort(function(a,b){return tn(a).localeCompare(tn(b));});
  var mx=D.c.maxGames||0,mp=mustPlay(D,i,md);
  return '<option value="">'+empty+'</option>'+arr.map(function(s){var gp=gamesBefore(D,i,s,md),maxed=mx&&gp>=mx;return '<option value="'+esc(s)+'"'+(s===sel?' selected':'')+((taken.has(s)||maxed)&&s!==sel?' disabled':'')+'>'+esc(tn(s))+' · '+fs(price(D,own,s))+' stars'+(maxed?' · '+gp+'/'+mx+' played, must sell':'')+(mp.indexOf(s)>=0?' · must play':'')+'</option>';}).join('');
}
function vEditor(D){
  var d=S.ui.draft;
  var h=(d.md===D.window?mustSellHtml(D):'')+'<div class="panel"><div class="sec-h"><h3>Matchday '+d.md+' · '+(D.mdMap[d.md]?'edit':'new')+'</h3><span class="sub">Starters first. Add a joker to replace a starter. Leave scores empty to save a plan.</span></div>';
  h+='<div class="legend">'+D.P.map(function(p,i){return '<span>'+dot(i)+esc(p.name)+'</span>';}).join('')+'</div>';
  d.rows.forEach(function(r,ri){
    function side(i){
      var tkS=new Set(),tkJ=new Set();
      d.rows.forEach(function(o,oi){if(oi===ri)return;if(o.s[i])tkS.add(o.s[i]);if(o.s[i])tkJ.add(o.s[i]);if(o.j[i])tkJ.add(o.j[i]);});
      if(r.s[i])tkJ.add(r.s[i]);
      return '<div class="side"><div><div class="lbl">'+dot(i)+esc(D.P[i].name)+'</div><select data-bind="draft" data-row="'+ri+'" data-f="s" data-i="'+i+'" aria-label="'+esc(D.P[i].name)+' starter, slot '+r.slot+'">'+teamOpts(D,i,d.md,r.s[i],tkS,'Choose team')+'</select></div>'+
        '<div><div class="lbl">Joker (optional)</div><select data-bind="draft" data-row="'+ri+'" data-f="j" data-i="'+i+'" aria-label="'+esc(D.P[i].name)+' joker, slot '+r.slot+'">'+teamOpts(D,i,d.md,r.j[i],tkJ,'No joker')+'</select></div></div>';
    }
    h+='<div class="erow"><span class="sl num">#'+r.slot+'</span>'+side(0)+'<div class="gl"><input class="g num" inputmode="numeric" maxlength="2" data-bind="goal" data-row="'+ri+'" data-i="0" value="'+esc(r.g[0])+'" aria-label="'+esc(D.P[0].name)+' goals, slot '+r.slot+'"><span>–</span><input class="g num" inputmode="numeric" maxlength="2" data-bind="goal" data-row="'+ri+'" data-i="1" value="'+esc(r.g[1])+'" aria-label="'+esc(D.P[1].name)+' goals, slot '+r.slot+'"></div>'+side(1)+'</div>';
  });
  h+='<div id="edit-status" style="margin-top:12px">'+editStatus(D)+'</div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" data-act="save-md" id="save-md"'+(checkMatchday(D,S.ui.draft).errs.length||S.ui.busy?' disabled':'')+'>Save matchday</button><button class="btn ghost" data-act="cancel-md">Cancel</button></div></div>';
  return h;
}
function vMatchdays(D){
  if(!D.draftDone)return '<div class="empty">The season starts after the draft. <a href="#overview">Go to the draft →</a></div>';
  var maxAny=D.mds.length?D.mds[D.mds.length-1].md:0,ui=S.ui,next=D.champ==null&&D.mds.every(function(g){return g.complete;})?maxAny+1:0;
  if(ui.md==null||(ui.md>maxAny&&ui.md!==next)){ui.md=maxAny||1;ui.edit=false;ui.draft=null;}
  var h='<div class="chips" role="group" aria-label="Matchday">';
  for(var n=1;n<=maxAny;n++){h+='<button class="chip num" aria-pressed="'+(ui.md===n)+'" data-act="pick-md" data-md="'+n+'">MD '+n+'</button>';}
  if(next)h+='<button class="chip new" aria-pressed="'+(ui.md===next)+'" data-act="pick-md" data-md="'+next+'">+ MD '+next+'</button>';
  h+='</div>';
  var g=D.mdMap[ui.md];
  if(ui.edit||!g){if(!ui.draft||ui.draft.md!==ui.md)ui.draft=openEditor(D,ui.md);ui.edit=true;return h+vEditor(D);}
  h+='<section class="panel"><div class="sec-h"><h3>Matchday '+g.md+'</h3><button class="btn ghost sm" data-act="edit-md">Edit lineups &amp; scores</button></div>'+scoreLines(D,g)+mdSummary(D,g)+'</section>';
  if(!g.complete&&D.champ==null&&g.md===maxAny)h+='<p class="sub" style="margin:0">Matchday '+(g.md+1)+' and the next transfers open when all '+D.slots+' scores are in.</p>';
  return h;
}

/* transfers */
function tfStatusHtml(r){return r.msgs.map(function(m){return '<p class="msg '+m[0]+'">'+(m[0]==='ok'?'':'')+esc(m[1])+'</p>';}).join('');}
function vTransfers(D){
  if(!D.draftDone)return '<div class="empty">Transfers open after the draft. <a href="#overview">Go to the draft →</a></div>';
  var tf=S.ui.tf,pi=tf.pi,c=D.c,r=checkTransfer(D,tf),own=r.own,oth=r.oth;
  var h=mustSellHtml(D)+'<section class="panel"><div class="sec-h"><h2>New transfer</h2><span class="sub">'+(transfersClosed(D)?'Closed':'Takes effect from matchday '+D.window)+'</span></div>';
  h+='<div class="seg" role="group" aria-label="Player" style="margin-bottom:12px">'+D.P.map(function(p,i){return '<button data-act="tf-player" data-i="'+i+'" aria-pressed="'+(pi===i)+'">'+dot(i)+esc(p.name)+'</button>';}).join('')+'</div>';
  h+='<p class="sub num" style="margin:0 0 6px">'+esc(D.P[pi].name)+': '+fs(r.used)+' of '+c.budget+' stars used · '+r.cnt+' of '+c.maxTransfers+' transfers used this window</p>';
  var pct=Math.min(100,r.used/c.budget*100),pa=Math.min(100,r.after/c.budget*100);
  h+='<div class="bar" aria-hidden="true"><i class="p'+pi+(r.after>c.budget?' over':'')+'" style="width:'+(tf.out&&tf.inn?pa:pct)+'%"></i></div>';
  var outs=[...own].sort(function(a,b){return tn(a).localeCompare(tn(b));});
  function spent(s){return gamesBefore(D,pi,s,D.window)>=c.maxGames;}
  function over(s){return tf.out&&(r.used-price(D,own,tf.out)+ts_(s))>c.budget+1e-9;}
  var catalog=Object.keys(S.teams).filter(function(s){return !own.has(s);}).sort(function(a,b){return ts_(b)-ts_(a)||ovr(b)-ovr(a)||tn(a).localeCompare(tn(b));});
  h+='<div class="fgrid"><div class="field"><label for="tf-out">Sell</label><select id="tf-out" data-bind="tf" data-f="out"><option value="">Choose a team to sell</option>'+outs.map(function(s){var g=gamesBefore(D,pi,s,D.window),ok=g>=c.minGames;return '<option value="'+esc(s)+'"'+(tf.out===s?' selected':'')+(ok?'':' disabled')+'>'+esc(tn(s))+' · paid '+fs(price(D,own,s))+' stars · '+g+' game'+(g===1?'':'s')+(ok?'':' (not yet)')+(c.maxGames&&g>=c.maxGames?' · must sell':'')+'</option>';}).join('')+'</select></div>'+
   '<div class="field"><label for="tf-in">Sign</label><select id="tf-in" data-bind="tf" data-f="inn"><option value="">Choose a team to sign</option>'+catalog.map(function(s){var o=oth.has(s),ov=over(s),mx=spent(s);return '<option value="'+esc(s)+'"'+(tf.inn===s?' selected':'')+(o||ov||mx?' disabled':'')+'>'+esc(tn(s))+' · '+fs(ts_(s))+' stars'+(ovr(s)?' · '+ovr(s):'')+(o?' (owned by '+esc(D.P[1-pi].name)+')':mx?' (no games left)':ov?' (over budget)':'')+'</option>';}).join('')+'<option value="__new__"'+(tf.inn==='__new__'?' selected':'')+'>+ Add a club that is not listed…</option></select></div></div>';
  if(tf.inn==='__new__')h+='<div class="fgrid" style="margin-top:12px"><div class="field"><label for="tf-nu">New club name</label><input id="tf-nu" data-bind="tfx" data-f="nu" value="'+esc(tf.nu)+'" placeholder="e.g. PAOK"></div><div class="field"><label for="tf-ns">Stars</label><select id="tf-ns" data-bind="tf" data-f="ns">'+[0.5,1,1.5,2,2.5,3,3.5,4,4.5,5].map(function(n){return '<option value="'+n+'"'+(parseFloat(tf.ns)===n?' selected':'')+'>'+n+' stars</option>';}).join('')+'</select></div></div>';
  h+='<div class="field" style="margin-top:12px"><label for="tf-note">Note (optional)</label><input id="tf-note" data-bind="tfx" data-f="note" value="'+esc(tf.note)+'"></div>';
  h+='<div id="tf-status" style="margin-top:10px">'+tfStatusHtml(r)+'</div><div style="margin-top:10px"><button class="btn" id="tf-go" data-act="tf-go"'+(r.ok&&!S.ui.busy?'':' disabled')+'>Confirm transfer</button></div></section>';
  h+='<section><div class="sec-h"><h2>Club market</h2><span class="sub">Not in '+esc(D.P[pi].name)+'’s squad · tap to sign · number = team overall</span></div><div class="panel">'+
    poolHtml({act:'tf-pick',sel:tf.inn,hide:own,dis:function(s){return oth.has(s)||over(s)||spent(s);},dotf:function(s){return oth.has(s)?dot(1-pi):'';}})+
    '<p class="sub" style="margin:6px 0 0">A dot marks a club '+esc(D.P[1-pi].name)+' owns. It can be signed once they sell it.</p></div></section>';
  var tr=D.trs.slice().reverse();
  h+='<section><div class="sec-h"><h2>Transfer history</h2><span class="sub num">'+tr.length+' transfers</span></div><div class="panel tw"><table><thead><tr><th>Window</th><th>Player</th><th>Sold</th><th>Signed</th><th class="r">Stars</th><th></th></tr></thead><tbody>'+
   (tr.length?tr.map(function(t){var pj=playerIndex(t.player),po=soldFor(D,t),pn=t.price!=null?+t.price:ts_(t.inn),d=pn-po,canDel=t.window>=D.window&&!transfersClosed(D);
     return '<tr><td class="num">Before MD '+t.window+'</td><td>'+dot(pj)+esc(D.P[pj]?D.P[pj].name:t.player)+'</td><td>'+tl(t.out)+' '+rt(po)+'</td><td>'+tl(t.inn)+' '+rt(pn)+'</td><td class="r">'+(d>0?'+':'')+fs(d)+'</td><td class="r">'+(canDel?(S.ui.del===t.id?'<button class="btn sm" data-act="del-tr" data-id="'+esc(t.id)+'">Sure? Remove</button>':'<button class="btn ghost sm" data-act="del-tr" data-id="'+esc(t.id)+'">Undo</button>'):'')+'</td></tr>';}).join(''):'<tr><td colspan="6" class="sub">No transfers yet.</td></tr>')+'</tbody></table></div></section>';
  var px=S.ui.px,all=Object.keys(S.teams).sort(function(a,b){return tn(a).localeCompare(tn(b));}),cs=px.s||(px.t?String(ts_(px.t)):'');
  h+='<section class="panel"><div class="sec-h"><h2>Club prices</h2><span class="sub">When EA changes a club’s stars, update it here. Owned clubs keep the price they were bought at.</span></div>'+
   '<div class="fgrid"><div class="field"><label for="px-t">Club</label><select id="px-t" data-bind="px" data-f="t"><option value="">Choose a club</option>'+all.map(function(s){return '<option value="'+esc(s)+'"'+(px.t===s?' selected':'')+'>'+esc(tn(s))+' · '+fs(ts_(s))+' stars</option>';}).join('')+'</select></div>'+
   '<div class="field"><label for="px-s">Stars now</label><select id="px-s" data-bind="px" data-f="s">'+[0.5,1,1.5,2,2.5,3,3.5,4,4.5,5].map(function(n){return '<option value="'+n+'"'+(cs===String(n)?' selected':'')+'>'+n+' stars</option>';}).join('')+'</select></div></div>'+
   '<div style="margin-top:12px"><button class="btn" data-act="px-go"'+(px.t&&!S.ui.busy&&cs&&parseFloat(cs)!==ts_(px.t)?'':' disabled')+'>Save price</button></div></section>';
  h+='<p class="sub">Rules: '+c.budget+' stars squad limit, checked on every transfer · a club costs its stars when bought, fixed while owned · one owner per club · '+c.maxTransfers+' transfers per player per window · a team must play '+c.minGames+' games before it can be sold, and after '+c.maxGames+' games it must be sold and cannot come back · transfers are closed while a matchday is being played · a team that misses '+c.maxIdle+' matchdays in a row must play in the next one · first to '+c.target+' matchdays wins.</p>';
  return h;
}
/* teams */
function allEntries(D){
  var keys={};
  Object.keys(D.ts).forEach(function(k){keys[k]=1;});
  D.picks.forEach(function(p){keys[playerIndex(p.player)+'|'+p.team]=1;});
  D.trs.forEach(function(t){keys[playerIndex(t.player)+'|'+t.inn]=1;});
  return Object.keys(keys).map(function(k){var a=k.split('|'),i=+a[0],s=a.slice(1).join('|');var x=D.ts[k]||{pi:i,slug:s,P:0,W:0,D:0,L:0,GF:0,GA:0,form:[],games:[]};return x;});
}
function history(D,x){
  var id=D.P[x.pi].id,out=[];
  D.picks.forEach(function(p){if(p.player===id&&p.team===x.slug)out.push('Drafted with pick '+p.n+' for '+fs(p.price)+' stars');});
  D.trs.forEach(function(t){if(t.player!==id)return;if(t.inn===x.slug)out.push('Signed before MD '+t.window+(t.price!=null?' for '+fs(t.price)+' stars':''));if(t.out===x.slug)out.push('Sold before MD '+t.window);});
  return out.join(' · ');
}
function vTeams(D){
  var f=S.ui.filter,cur=[0,1].map(function(i){return D.ownedAt(i,Infinity);});
  var rows=allEntries(D).filter(function(x){return f==='all'||(f==='active'?cur[x.pi].has(x.slug):String(x.pi)===f);});
  var so=S.ui.sort;
  function val(x,k){switch(k){case 'team':return tn(x.slug).toLowerCase();case 'status':return cur[x.pi].has(x.slug)?(D.c.maxGames&&x.P>=D.c.maxGames?0:1):2;case 'stars':return (D.paid[x.pi+'|'+x.slug]||0);case 'GD':return x.GF-x.GA;case 'ppg':return x.P?(3*x.W+x.D)/x.P:-1;default:return x[k];}}
  rows.sort(function(a,b){var va=val(a,so.k),vb=val(b,so.k),c=typeof va==='string'?va.localeCompare(vb):va-vb;return (c*so.d)||tn(a.slug).localeCompare(tn(b.slug));});
  var cols=[['team','Team',''],['status','Status',''],['stars','Paid','r'],['P','P','r'],['W','W','r'],['D','D','r'],['L','L','r'],['GF','GF','r'],['GA','GA','r'],['GD','GD','r'],['ppg','Pts/G','r']];
  var th=cols.map(function(c){var on=so.k===c[0];return '<th class="'+c[2]+'" aria-sort="'+(on?(so.d>0?'ascending':'descending'):'none')+'"><button class="sortb" data-act="sort" data-k="'+c[0]+'">'+c[1]+(on?(so.d>0?' ▲':' ▼'):'')+'</button></th>';}).join('');
  var h='<div class="chips" role="group" aria-label="Filter">'+[['all','All teams'],['active','Active now'],['0',D.P[0].name],['1',D.P[1].name]].map(function(a){return '<button class="chip" aria-pressed="'+(f===a[0])+'" data-act="filter" data-f="'+a[0]+'">'+esc(a[1])+'</button>';}).join('')+'</div>';
  h+='<div class="panel tw"><table><thead><tr>'+th+'<th>Form</th></tr></thead><tbody>';
  rows.forEach(function(x){
    var key=x.pi+'|'+x.slug,open=S.ui.open[key],act=cur[x.pi].has(x.slug);
    h+='<tr><td><button class="btn ghost sm" style="display:inline-flex;align-items:center;box-shadow:none;min-height:0;border:0;padding:0;background:none;font-weight:600;cursor:pointer;text-align:left" data-act="toggle-team" data-k="'+esc(key)+'" aria-expanded="'+!!open+'">'+dot(x.pi)+tl(x.slug)+'</button></td><td>'+(act?(D.c.maxGames&&x.P>=D.c.maxGames?'<span class="tag no">Must sell</span>':(toPlay(D,x.pi).indexOf(x.slug)>=0?'<span class="tag jk">Must play</span>':'<span class="tag ok">Active</span>')):'<span class="tag">Sold</span>')+'</td><td class="r">'+rt((D.paid[x.pi+'|'+x.slug]||0))+'</td><td class="r">'+x.P+'</td><td class="r">'+x.W+'</td><td class="r">'+x.D+'</td><td class="r">'+x.L+'</td><td class="r">'+x.GF+'</td><td class="r">'+x.GA+'</td><td class="r">'+sgn(x.GF-x.GA)+'</td><td class="r">'+ppg(x)+'</td><td>'+(x.form.length?formHtml(x.form,5):'')+'</td></tr>';
    if(open)h+='<tr class="team-d"><td colspan="12"><div class="sub" style="margin-bottom:6px">'+esc(D.P[x.pi].name)+' · '+esc(history(D,x))+'</div>'+(x.games.length?x.games.map(function(g){return '<div class="num" style="display:flex;gap:10px;align-items:center;padding:2px 0">'+pill(g.r)+'<span class="sub" style="width:48px">MD '+g.md+'</span><span>vs '+tl(g.opp)+'</span><b>'+g.gf+'–'+g.ga+'</b></div>';}).join(''):'<span class="sub">No games played yet.</span>')+'</td></tr>';
  });
  return h+'</tbody></table></div>';
}

/* stats */
function niceStep(max){return [5,10,20,25,50,100,200].filter(function(s){return max/s<=5;})[0]||200;}
function chartRace(D){
  var gs=D.mds.filter(function(g){return g.scored>0;});if(!gs.length)return '<p class="sub">No results yet.</p>';
  var n=gs.length,c0=[0],c1=[0];gs.forEach(function(g){c0.push(c0[c0.length-1]+g.pts[0]);c1.push(c1[c1.length-1]+g.pts[1]);});
  var W=640,H=250,L=34,R=84,T=14,B=28,max=Math.max.apply(null,c0.concat(c1)),step=niceStep(max),ym=Math.ceil(max/step)*step||step;
  function X(i){return L+(W-L-R)*i/n;}function Y(v){return T+(H-T-B)*(1-v/ym);}
  var s='<svg viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="Cumulative points after each matchday">';
  for(var v=0;v<=ym;v+=step)s+='<line class="grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text x="'+(L-6)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>';
  for(var i=0;i<=n;i++)s+='<text x="'+X(i)+'" y="'+(H-8)+'" text-anchor="middle">'+(i===0?'':'MD'+gs[i-1].md)+'</text>';
  [c0,c1].forEach(function(c,pi){
    var col='var(--p'+pi+')';
    s+='<polyline fill="none" stroke="'+col+'" stroke-width="2" stroke-linejoin="round" points="'+c.map(function(v,i){return X(i)+','+Y(v);}).join(' ')+'"/>';
    c.forEach(function(v,i){if(i>0)s+='<circle cx="'+X(i)+'" cy="'+Y(v)+'" r="'+(i===n?5:3.5)+'" fill="'+col+'" stroke="var(--surface)" stroke-width="2"/>';});
  });
  var e0=Y(c0[n]),e1=Y(c1[n]);if(Math.abs(e0-e1)<14){if(e0<=e1){e0-=7;e1+=7;}else{e0+=7;e1-=7;}}
  s+='<text class="lbl" x="'+(X(n)+10)+'" y="'+(e0+4)+'">'+esc(D.P[0].name)+' '+c0[n]+'</text><text class="lbl" x="'+(X(n)+10)+'" y="'+(e1+4)+'">'+esc(D.P[1].name)+' '+c1[n]+'</text>';
  for(var k=1;k<=n;k++){s+='<rect x="'+(X(k)-(W-L-R)/n/2)+'" y="'+T+'" width="'+((W-L-R)/n)+'" height="'+(H-T-B)+'" fill="transparent" data-tip="After MD '+gs[k-1].md+': '+esc(D.P[0].name)+' '+c0[k]+' · '+esc(D.P[1].name)+' '+c1[k]+'"/>';}
  return s+'</svg>';
}
function chartMargin(D){
  var gs=D.mds.filter(function(g){return g.scored>0;});if(!gs.length)return '<p class="sub">No results yet.</p>';
  var W=640,H=210,L=34,R=10,T=18,B=28,max=Math.max(4,Math.max.apply(null,gs.map(function(g){return Math.abs(g.gd);}))),ym=Math.ceil(max/5)*5;
  var n=gs.length,bw=(W-L-R)/n;function Y(v){return T+(H-T-B)*(1-(v+ym)/(2*ym));}
  var s='<svg viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="Goal margin per matchday">';
  [-ym,0,ym].forEach(function(v){s+='<line class="grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text x="'+(L-6)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+sgn(v)+'</text>';});
  gs.forEach(function(g,i){var x=L+bw*i+bw*.2,w=bw*.6,y0=Y(0),y1=Y(g.gd),pi=g.gd>=0?0:1,top=Math.min(y0,y1),h=Math.max(2,Math.abs(y1-y0));
    s+='<rect x="'+x+'" y="'+(g.gd>=0?top:y0)+'" width="'+w+'" height="'+h+'" rx="3" fill="var(--p'+pi+')"/><text class="lbl" x="'+(x+w/2)+'" y="'+(g.gd>=0?top-4:y0+h+12)+'" text-anchor="middle">'+sgn(g.gd)+'</text><text x="'+(x+w/2)+'" y="'+(H-8)+'" text-anchor="middle">MD'+g.md+'</text>';
    s+='<rect x="'+(L+bw*i)+'" y="'+T+'" width="'+bw+'" height="'+(H-T-B)+'" fill="transparent" data-tip="MD '+g.md+': goals '+g.gf[0]+'–'+g.gf[1]+' · '+(g.winner==null?'in progress':g.winner<0?'level':esc(D.P[g.winner].name)+' won')+'"/>';});
  return s+'</svg>';
}
function teamBars(D){
  var rows=allEntries(D).filter(function(x){return x.P>=2;}).sort(function(a,b){return ((3*b.W+b.D)/b.P)-((3*a.W+a.D)/a.P)||b.P-a.P;}).slice(0,12);
  if(!rows.length)return '<p class="sub">Teams need two games to appear here.</p>';
  return rows.map(function(x){var v=(3*x.W+x.D)/x.P;return '<div class="hbar" data-tip="'+esc(tn(x.slug))+': '+x.W+'W '+x.D+'D '+x.L+'L in '+x.P+' games"><span class="t">'+dot(x.pi)+'<span>'+tl(x.slug)+'</span></span><span class="tr"><i class="p'+x.pi+'" style="width:'+(v/3*100)+'%"></i></span><b class="num">'+v.toFixed(2)+'</b></div>';}).join('');
}
function records(D){
  var P=D.P,out=[];
  var per=[0,1].map(function(i){
    var gs=D.scoredGames,best=null,run=0,longest=0,cur=0,curT='';
    gs.forEach(function(m){var r=m.r[i];if(r==='W'){run++;longest=Math.max(longest,run);var mg=m.g[i]-m.g[1-i];if(!best||mg>best.mg||(mg===best.mg&&m.g[i]>best.gf))best={mg:mg,gf:m.g[i],m:m};}else run=0;});
    for(var k=gs.length-1;k>=0;k--){var r=gs[k].r[i];if(!curT)curT=r;if(r===curT)cur++;else break;}
    return {best:best,longest:longest,cur:curT?curT+cur:'—'};
  });
  function bw(i){var b=per[i].best;return b?tl(b.m.f[i])+' '+b.m.g[i]+'–'+b.m.g[1-i]+' '+tl(b.m.f[1-i])+' (MD'+b.m.md+')':'—';}
  var s=D.st,n=D.scoredGames.length||1;
  return [
   ['Games won',s[0].W+' ('+Math.round(s[0].W/n*100)+'%)',s[1].W+' ('+Math.round(s[1].W/n*100)+'%)'],
   ['Goals per game',(s[0].GF/n).toFixed(2),(s[1].GF/n).toFixed(2)],
   ['Goals conceded per game',(s[0].GA/n).toFixed(2),(s[1].GA/n).toFixed(2)],
   ['Matchdays won',D.mdw[0],D.mdw[1]],
   ['Longest winning run',per[0].longest,per[1].longest],
   ['Current run',per[0].cur,per[1].cur],
   ['Biggest win',bw(0),bw(1)]
  ].map(function(r){return '<tr><td>'+r[0]+'</td><td>'+r[1]+'</td><td>'+r[2]+'</td></tr>';}).join('');
}
function vStats(D){
  if(!D.scoredGames.length)return allTime(D)+'<div class="empty">Play some FC27 games and the stats will appear here.</div>';
  var hi=D.scoredGames.slice().sort(function(a,b){return (b.g[0]+b.g[1])-(a.g[0]+a.g[1]);})[0];
  var pairs={};D.scoredGames.forEach(function(m){var k=m.f[0]+'|'+m.f[1];(pairs[k]||(pairs[k]=[])).push(m);});
  var re=Object.keys(pairs).filter(function(k){return pairs[k].length>1;});
  var h=allTime(D);
  h+='<section class="panel tw"><div class="sec-h"><h2>FC27 head to head</h2></div><table><thead><tr><th></th><th>'+dot(0)+esc(D.P[0].name)+'</th><th>'+dot(1)+esc(D.P[1].name)+'</th></tr></thead><tbody>'+records(D)+'</tbody></table>'+
   '<p class="sub" style="margin:10px 0 0">Highest scoring game: '+tl(hi.f[0])+' '+hi.g[0]+'–'+hi.g[1]+' '+tl(hi.f[1])+' (MD '+hi.md+')</p></section>';
  h+='<div class="grid2"><section class="panel"><div class="sec-h"><h3>Points race</h3><span class="sub">Cumulative, after each matchday</span></div>'+chartRace(D)+'</section>'+
   '<section class="panel"><div class="sec-h"><h3>Matchday margin</h3><span class="sub">Goals, '+esc(D.P[0].name)+' minus '+esc(D.P[1].name)+'</span></div>'+chartMargin(D)+'</section></div>';
  h+='<section class="panel"><div class="sec-h"><h3>Best teams</h3><span class="sub">Points per game, minimum 2 games · <a href="#teams">full table</a></span></div>'+teamBars(D)+'</section>';
  if(re.length)h+='<section class="panel tw"><div class="sec-h"><h3>Rematches</h3><span class="sub">Same two teams meeting again</span></div><table><thead><tr><th>Fixture</th><th>Results</th></tr></thead><tbody>'+re.map(function(k){var ms=pairs[k];return '<tr><td>'+tl(ms[0].f[0])+' <span class="sub">v</span> '+tl(ms[0].f[1])+'</td><td class="num">'+ms.map(function(m){return 'MD'+m.md+' '+m.g[0]+'–'+m.g[1];}).join(' · ')+'</td></tr>';}).join('')+'</tbody></table></section>';
  return h;
}

function allTime(D){
  var P=D.P,f=FC26.st,n=D.st,mw=D.mdw;
  function rec(s){return s.W+'–'+s.D+'–'+s.L;}
  function pts(s){return 3*s.W+s.D;}
  var tot=[0,1].map(function(i){return {W:f[i].W+n[i].W,D:f[i].D+n[i].D,L:f[i].L+n[i].L};});
  var rows=[['<a href="'+FC26.url+'">FC26</a>',f,FC26.md],['FC27',n,mw],['<b>All time</b>',tot,[FC26.md[0]+mw[0],FC26.md[1]+mw[1]]]];
  return '<section class="panel tw"><div class="sec-h"><h2>All-time</h2><span class="sub">Won–drawn–lost · points · matchdays won</span></div><table><thead><tr><th>Season</th><th>'+dot(0)+esc(P[0].name)+'</th><th class="r">Pts</th><th class="r">MDs</th><th>'+dot(1)+esc(P[1].name)+'</th><th class="r">Pts</th><th class="r">MDs</th></tr></thead><tbody>'+
   rows.map(function(r){return '<tr><td>'+r[0]+'</td><td class="num">'+rec(r[1][0])+'</td><td class="r">'+pts(r[1][0])+'</td><td class="r">'+r[2][0]+'</td><td class="num">'+rec(r[1][1])+'</td><td class="r">'+pts(r[1][1])+'</td><td class="r">'+r[2][1]+'</td></tr>';}).join('')+'</tbody></table></section>';
}

/* ---------- data ---------- */
/** Something new from the server, from this phone's own save, or from signing in or out. */
function changed(){
  var by={clubs:{},draft:[],matches:[],transfers:[]};
  Object.keys(api.docs).forEach(function(p){var k=p.indexOf('/'),c=p.slice(0,k),id=p.slice(k+1),d=api.docs[p];if(c==='clubs')by.clubs[id]=d;else by[c].push(Object.assign({},d,{id:id}));});
  S.clubs=by.clubs;S.teams=buildTeams(CLUBS,by.clubs);
  S.D=derive({teams:S.teams,draft:by.draft,matches:by.matches,transfers:by.transfers});
  var d=S.ui.draft;
  if(d){d=S.ui.draft=rebase(S.D,d);
    // An empty editor that nobody typed in gives way to the matchday the other phone has just saved.
    if(d.isNew&&S.D.mdMap[d.md]&&same(d.rows,d.base)&&!S.ui.busy){S.ui.draft=null;S.ui.edit=false;}}
  if(S.log&&api.who&&S.log.rev!==api.rev)loadLog();
  if(!S.ui.busy)render();
}
function openEditor(D,md){var rows=rowsOf(D,md);return {md:md,rows:rows,base:rowsOf(D,md),clash:[],isNew:!D.mdMap[md]};}

/* ---------- render ---------- */
function vLogin(){
  var l=S.ui.login;
  return '<form class="panel login" id="login"><h2>FC27 Tournament</h2>'+
   '<div class="seg" role="group" aria-label="Who are you?">'+RULES.players.map(function(p,i){return '<button type="button" data-act="who" data-i="'+p.id+'" aria-pressed="'+(l.who===p.id)+'">'+dot(i)+esc(p.name)+'</button>';}).join('')+'</div>'+
   '<div class="field"><label for="pass">Passcode</label><input id="pass" type="password" autocomplete="current-password" required></div>'+
   (l.err?'<p class="msg err" role="alert">'+esc(l.err)+'</p>':'')+'<button class="btn"'+(l.busy||!l.who?' disabled':'')+'>'+(l.who?'Enter':'Choose who you are')+'</button></form>';
}
function vFoot(){
  return '<div class="foot"><span>Signed in as '+esc(RULES.players[playerIndex(api.who)].name)+'</span><button data-act="log" aria-expanded="'+!!S.log+'">'+(S.log?'Hide changes':'Recent changes')+'</button><button data-act="logout">Sign out</button></div>'+(S.log?vLog():'');
}
/** What one save changed, in words. */
function logText(l){
  var id=l.path.split('/'),a=l.after,b=l.before,x=a||b,who=x.player?RULES.players[playerIndex(x.player)].name:'';
  function res(m){return m?tn(m.j[0]||m.s[0])+' '+(m.g?m.g[0]+'–'+m.g[1]:'v')+' '+tn(m.j[1]||m.s[1]):'empty';}
  if(id[0]==='draft')return a?who+' drafted '+tn(x.team)+' (pick '+x.n+')':'Pick '+x.n+' undone: '+tn(x.team);
  if(id[0]==='transfers')return (a?'':'Transfer undone: ')+who+' sold '+tn(x.out)+', signed '+tn(x.inn)+' (before matchday '+x.window+')';
  if(id[0]==='matches'){
    var moved=b&&a&&!same([a.s,a.j],[b.s,b.j]);
    return 'Matchday '+x.md+', game '+x.slot+': '+res(a)+(!b||a&&!moved&&!b.g?'':' (was '+(moved||!a?res(b):b.g[0]+'–'+b.g[1])+')');}
  return tn(id[1])+' costs '+fs(x.stars)+' stars';
}
function vLog(){
  if(!S.log.rows)return '<p class="sub">Loading…</p>';
  var saves=[];S.log.rows.forEach(function(l){var p=saves[saves.length-1];if(p&&p[0].rev===l.rev)p.unshift(l);else saves.push([l]);}); // one line per save, newest first
  return '<section class="panel tw log"><table><thead><tr><th>When</th><th>By</th><th>Change</th></tr></thead><tbody>'+(saves.map(function(p){
    return '<tr><td class="sub">'+new Date(p[0].at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'</td><td>'+esc(RULES.players[playerIndex(p[0].who)].name)+'</td><td>'+p.map(function(l){return '<span class="now">'+esc(logText(l))+'</span>';}).join('')+'</td></tr>';}).join('')||'<tr><td colspan="3" class="sub">Nothing yet.</td></tr>')+'</tbody></table></section>';
}
function loadLog(){S.log={rev:api.rev,rows:S.log&&S.log.rows};api.call('log').then(function(r){if(S.log){S.log.rows=r.log;render();}}).catch(werr);}
function keyOf(el){return el&&(el.id?'#'+el.id:el.dataset&&el.dataset.bind?['bind','row','f','i'].map(function(k){return el.dataset[k]==null?'':'[data-'+k+'="'+el.dataset[k]+'"]';}).join(''):'');}
function render(){
  var app=document.getElementById('app'),tabs=document.getElementById('tabs'),sub=document.getElementById('sub');
  // The whole page is drawn again, also while someone types: put the cursor and the typed text back where they were.
  var was=document.activeElement,key=keyOf(was),val=key&&was.value,sel=null;try{sel=key?[was.selectionStart,was.selectionEnd]:null;}catch(e){}
  tabs.innerHTML=api.who?TABS.map(function(t){return '<button class="tab" data-act="tab" data-t="'+t[0]+'"'+(S.ui.tab===t[0]?' aria-current="page"':'')+'>'+t[1]+'</button>';}).join(''):'';
  if(!api.who){sub.textContent='';app.innerHTML=S.booting?'<div class="empty">'+(api.online?'Loading the tournament…':'No connection. Trying again…')+'</div>':vLogin();}
  else{
    var D=S.D;
    sub.textContent=D.draftDone?D.P[0].name+' vs '+D.P[1].name+' · '+D.scoredGames.length+' games · first to '+D.c.target+' matchdays':'Draft · pick '+(D.picks.length+1)+' of '+(2*D.c.draftSize);
    var t=S.ui.tab,h=api.online?'':'<p class="banner" style="margin:0" role="status"><b>No connection.</b> You see the last results this phone received.</p>';
    h+=t==='matchdays'?vMatchdays(D):t==='transfers'?vTransfers(D):t==='teams'?vTeams(D):t==='stats'?vStats(D):vOverview(D);
    app.innerHTML=h+'<div>'+vFoot()+'</div>';
  }
  if(key&&was!==document.activeElement){var el=app.querySelector(key);if(el&&!el.disabled){if(el.id==='pass')el.value=val;el.focus({preventScroll:true});if(sel&&sel[0]!=null)try{el.setSelectionRange(sel[0],sel[1]);}catch(e){}}}
}

/* ---------- saving ---------- */
function werr(e){var c=e&&e.code;if(c==='signed-out')return;
  flash(c==='changed'?'The other phone saved something first. Check this and try again.':c==='offline'?'Not saved: no connection. Try again in a moment.':c==='refused'?'The server did not accept this.':'Something went wrong. Reload the page and try again.');
  if(!c)console.error(e);}
/** make() gives the writes, or null when there is nothing (more) to save. If the other phone was first, it is asked again with the new state. */
async function attempt(make,done){
  if(S.ui.busy)return;
  S.ui.busy=true;render();
  try{
    for(var k=0;;k++){
      var w=make();if(!w)throw Object.assign(new Error('changed'),{code:'changed'});
      try{if(w.length)await api.save(w);break;}catch(e){if(e.code!=='changed'||k>=3)throw e;}
    }
    done();
  }catch(e){werr(e);}
  S.ui.busy=false;render();
}
function saveMd(){
  var md=S.ui.draft.md;
  return attempt(function(){
    var D=S.D,d=S.ui.draft,first=!d.tried;d.tried=true;
    if(checkMatchday(D,d).errs.length||(!first&&d.clash.length>(d.seen||0)))return null;
    d.seen=d.clash.length;
    var w=[];d.rows.forEach(function(r,k){var doc=rowDoc(md,r);if(!same(r,d.base[k])||d.clash.indexOf(r.slot)>=0){if(doc||D.mdMap[md]&&D.mdMap[md].rows.some(function(m){return m.slot===r.slot;}))w.push({path:'matches/md'+pad(md)+'-s'+r.slot,data:doc});}});
    return w;
  },function(){S.ui.edit=false;S.ui.draft=null;flash('Matchday '+md+' saved');});
}
function submitTransfer(){
  var tf=S.ui.tf,win=S.D.window;
  return attempt(function(){
    var D=S.D,r=checkTransfer(D,tf),id=D.P[tf.pi].id,inn=tf.inn,w=[];if(!r.ok||D.window!==win)return null;
    if(inn==='__new__'){inn=slugify(tf.nu);w.push({path:'clubs/'+inn,data:{name:tf.nu.trim(),stars:r.price}});}
    var used=D.trs.filter(function(t){return t.window===win&&t.player===id;}).map(function(t){return t.seq;}),seq=[1,2,3,4].filter(function(n){return used.indexOf(n)<0;})[0];
    w.push({path:'transfers/w'+pad(win)+'-'+id+'-'+seq,data:{window:win,player:id,out:tf.out,inn:inn,price:r.price,seq:seq,note:tf.note.trim().slice(0,200)}});
    return w;
  },function(){flash('Transfer saved: '+tn(tf.out)+' out, '+tn(tf.inn==='__new__'?slugify(tf.nu):tf.inn)+' in');S.ui.tf=emptyTf(tf.pi);});
}
function emptyTf(pi){return {pi:pi,out:'',inn:'',nu:'',ns:'4',note:''};}
function undoTransfer(id){
  return attempt(function(){var t=S.D.trs.filter(function(t){return t.id===id;})[0];return t&&!undoTransferProblem(S.D,t)?[{path:'transfers/'+id,data:null}]:null;},function(){flash('Transfer removed');});
}
function draftPick(){
  var s=S.ui.dp,n=S.D.picks.length+1;
  return attempt(function(){
    var D=S.D,cur=draftNow(D),pr=ts_(s);if(!cur||!s||cur.n!==n||pr>cur.max||D.picks.some(function(p){return p.team===s;}))return null;
    return [{path:'draft/p'+pad(n),data:{n:n,player:D.P[cur.pi].id,team:s,price:pr}}];
  },function(){flash(tn(s)+' drafted by '+S.D.P[picker(n)].name);S.ui.dp='';S.ui.q='';});
}
function undoPick(id){
  return attempt(function(){var D=S.D,l=D.picks[D.picks.length-1];return l&&l.id===id&&canUndoPick(D)?[{path:'draft/'+id,data:null}]:null;},function(){flash('Pick undone');});
}
function savePrice(){
  var t=S.ui.px.t,v=parseFloat(S.ui.px.s);if(!t||!(v>=0.5&&v<=5))return;
  return attempt(function(){var c=S.clubs[t];return [{path:'clubs/'+t,data:c&&c.name?{name:c.name,stars:v}:{stars:v}}];},function(){flash(tn(t)+' now costs '+fs(v)+' stars');S.ui.px={t:'',s:''};});
}

/* ---------- events ---------- */
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act,ui=S.ui;
  if(a==='tab'){location.hash='#'+b.dataset.t;}
  else if(a==='pick-md'){ui.md=+b.dataset.md;ui.edit=false;ui.draft=null;render();}
  else if(a==='edit-md'){ui.edit=true;ui.draft=openEditor(S.D,ui.md);render();}
  else if(a==='cancel-md'){ui.edit=false;ui.draft=null;if(!S.D.mdMap[ui.md]){ui.md=S.D.mds.length?S.D.mds[S.D.mds.length-1].md:1;}render();}
  else if(a==='save-md'){saveMd();}
  else if(a==='tf-player'){ui.tf=emptyTf(+b.dataset.i);render();}
  else if(a==='who'){ui.login.who=b.dataset.i;render();}
  else if(a==='logout'){S.log=null;ui.draft=null;ui.edit=false;api.logout().catch(werr);}
  else if(a==='log'){if(S.log){S.log=null;render();}else{loadLog();render();}}
  else if(a==='tf-pick'){ui.tf.inn=ui.tf.inn===b.dataset.t?'':b.dataset.t;render();}
  else if(a==='tf-go'){submitTransfer();}
  else if(a==='del-tr'){
    var tr=S.D.trs.filter(function(t){return t.id===b.dataset.id;})[0],why=tr&&undoTransferProblem(S.D,tr);
    if(why)flash('Cannot undo. '+why);
    else if(ui.del===b.dataset.id){ui.del=null;undoTransfer(b.dataset.id);}
    else{ui.del=b.dataset.id;render();}
  }
  else if(a==='filter'){ui.filter=b.dataset.f;render();}
  else if(a==='sort'){var sk=b.dataset.k;ui.sort=ui.sort.k===sk?{k:sk,d:-ui.sort.d}:{k:sk,d:(sk==='team'||sk==='status')?1:-1};render();}
  else if(a==='toggle-team'){var k=b.dataset.k;ui.open[k]=!ui.open[k];render();}
  else if(a==='tier'){ui.tier=b.dataset.t;render();}
  else if(a==='dr-pick'){ui.dp=ui.dp===b.dataset.t?'':b.dataset.t;ui.del=null;render();}
  else if(a==='dr-clear'){ui.dp='';render();}
  else if(a==='dr-go'){draftPick();}
  else if(a==='dr-undo'){var lp=S.D.picks[S.D.picks.length-1];if(!lp)return;if(ui.del==='draft'){ui.del=null;undoPick(lp.id);}else{ui.del='draft';render();}}
  else if(a==='px-go'){savePrice();}
});
document.addEventListener('change',function(e){
  var t=e.target,bd=t.dataset.bind,ui=S.ui;if(!bd)return;
  if(bd==='draft'){var r=ui.draft.rows[+t.dataset.row],i=+t.dataset.i;r[t.dataset.f][i]=t.value;
    if(t.dataset.f==='s'&&r.j[i]===t.value)r.j[i]='';
    if(t.dataset.f==='s'&&!t.value)r.j[i]='';
    render();}
  else if(bd==='tf'){ui.tf[t.dataset.f]=t.value;if(t.dataset.f==='out'||t.dataset.f==='inn'){render();}else{refreshTf();}}
  else if(bd==='px'){ui.px[t.dataset.f]=t.value;if(t.dataset.f==='t')ui.px.s='';render();}
});
document.addEventListener('input',function(e){
  var t=e.target,bd=t.dataset.bind;if(!bd)return;
  if(bd==='goal'){S.ui.draft.rows[+t.dataset.row].g[+t.dataset.i]=t.value.trim();refreshEdit();}
  else if(bd==='tfx'){S.ui.tf[t.dataset.f]=t.value;refreshTf();}
  else if(bd==='q'){S.ui.q=t.value;applyPool();}
});
function refreshEdit(){var D=S.D,el=document.getElementById('edit-status');if(!el)return;el.innerHTML=editStatus(D);var b=document.getElementById('save-md');if(b)b.disabled=checkMatchday(D,S.ui.draft).errs.length>0||S.ui.busy;}
function refreshTf(){var D=S.D,el=document.getElementById('tf-status');if(!el)return;var r=checkTransfer(D,S.ui.tf);el.innerHTML=tfStatusHtml(r);var b=document.getElementById('tf-go');if(b)b.disabled=!r.ok||S.ui.busy;}
var tip=document.getElementById('tip');
document.addEventListener('mousemove',function(e){var t=e.target.closest&&e.target.closest('[data-tip]');if(!t){tip.style.display='none';return;}tip.textContent=t.getAttribute('data-tip');tip.style.display='block';tip.style.left=Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8)+'px';tip.style.top=(e.clientY+14)+'px';});
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-tip]');if(!t){tip.style.display='none';return;}if(e.pointerType==='touch'||!matchMedia('(hover:hover)').matches){tip.textContent=t.getAttribute('data-tip');tip.style.display='block';tip.style.left='12px';tip.style.top=(e.clientY+14)+'px';}});
function route(){var h=(location.hash||'').slice(1);S.ui.tab=TABS.some(function(t){return t[0]===h;})?h:'overview';render();window.scrollTo(0,0);}
window.addEventListener('hashchange',route);

/* ---------- start ---------- */
document.addEventListener('submit',async function(e){
  if(e.target.id!=='login')return;e.preventDefault();
  var l=S.ui.login,pass=document.getElementById('pass').value;if(!l.who||l.busy)return;
  l.busy=true;l.err='';render();
  try{await api.login(l.who,pass);try{localStorage.setItem('fc27-who',l.who);}catch(e){}S.ui.tf.pi=playerIndex(l.who);document.getElementById('pass')&&document.getElementById('pass').blur();}
  catch(e){l.err={wrong:'Wrong passcode.',wait:'Too many wrong tries. Wait an hour.',setup:'The site is not set up yet: its passcode is missing or too short.',offline:'No connection.'}[e.code]||'That did not work. Try again.';}
  l.busy=false;render();
});
async function boot(){
  try{S.ui.login.who=localStorage.getItem('fc27-who')||'';}catch(e){}
  S.booting=true;route();
  for(;;){
    try{await api.pull();S.ui.tf.pi=playerIndex(api.who);break;}catch(e){if(e.code!=='offline')break;await new Promise(function(r){setTimeout(r,3000);});}
  }
  S.booting=false;render();api.watch();
}
boot();
