/* File: assets/js/charts/huy-stories.js
 * Purpose: Charts and calculator for Huy's pages (chart E: a seasonal cycle chart and a year × season heatmap; chart F:
 *          waffles for the share view and bars for the rate) (story-winter, story-young, what-can-be-done), from huy-preview/js/huy-preview.js.
 *          The shared header, reading settings, navigation and age group come from interactions.js, so this copy leaves
 *          out the prototype's own initAccessibility() call and nav highlighting.
 *          Colours come from COLORS and bars use the shared rounded bar path (helpers.js), so these charts follow the
 *          site's colour rule and mark style.
 * Project: COS30045 · Team MienTayDuo */
// Wrapped in a function so its names (get, parse, initAccessibility, ...) do not clash with the shared scripts
(() => {
const order = ['0-7','8-16','17-25','26-39','40-64','65-74','75+'];
// Series colours come from the shared colour rule (shared-constants.js): blue = pedestrian admissions, grey = comparison
const colors = {blue:COLORS.admissions,grey:COLORS.comparison};
const one = n => Number(n).toFixed(1);
const parse = (row) => Object.fromEntries(Object.entries(row).map(([key,value]) => [key.trim(), String(value ?? '').trim() === '' || String(value).trim().toLowerCase() === 'n.p.' ? null : String(value).trim()]));
const number = (row,key) => { const n=Number(row[key]); return row[key] === null || !Number.isFinite(n) ? null : n; };
const get = async (filename,columns) => {
 const source=location.protocol==='file:'&&typeof PREVIEW_DATA!=='undefined'?PREVIEW_DATA[filename]:null;
 const rows=source?source.map(parse):await d3.csv(`data/${filename}`,parse);
 if(!rows.length || columns.some(c=>!Object.hasOwn(rows[0],c))) throw Error(`Invalid columns in ${filename}`);
 const numeric=columns.filter(c=>!['season','Age group'].includes(c));
 if(rows.some(row=>numeric.some(c=>number(row,c)===null))) throw Error(`Missing or invalid chart values in ${filename}`);
 return rows;
};
const svg = (target,title,desc,w,h) => {const root=d3.select(target).html('').append('svg').attr('width',w).attr('height',h).attr('role','group');root.append('title').text(title);root.append('desc').text(desc);return root;};
// A11Y: keyboard-focusable marks share their visible tooltip text with screen-reader labels.
const mark = (selection,label) => selection.attr('tabindex',0).attr('role','img').attr('aria-label',label);
// Chart E (Story 3). Average view: a cycle chart, one line per series across the four seasons, each measured against
// its own average season (100). Year view: a heatmap, one row per year and one column per season, coloured by the
// pedestrian share of road-injury admissions (one hue, light to dark); the selected year's row is outlined.
const SEASONS=['Summer','Autumn','Winter','Spring'];
const SHARE_RAMP=d3.interpolateRgb('#e6edf6','#0d2f5e'); // sequential blue: the share of admissions
const drawSeason = (avg,years,mode,year,showPed,showAll,onYear) => {
 const host=document.getElementById('season-chart'),w=Math.max(340,host.clientWidth),narrow=w<600;
 if(mode==='year'){
  const yrs=d3.range(2011,2022);
  const cell=(yr,season)=>years.find(d=>number(d,'Calendar year')===yr&&d.season===season);
  if(yrs.some(yr=>SEASONS.some(season=>!cell(yr,season))))throw Error('Missing season/year');
  const cells=yrs.flatMap(yr=>SEASONS.map(season=>({year:yr,season,value:number(cell(yr,season),'ped_share_pct')})));
  const m={l:narrow?48:64,r:8,t:34,b:8},rowH=narrow?30:34,gridW=Math.min(w-m.l-m.r,680),h=m.t+yrs.length*rowH+m.b;
  const chart=svg(host,'Heatmap of the pedestrian share of road injury admissions by year and season, 2011 to 2021','Winter is the darkest column in every year: the pedestrian share of road injury admissions is highest in winter. The selected year is outlined.',w,h);
  const x=d3.scaleBand(SEASONS,[m.l,m.l+gridW]).paddingInner(.04),y=d3.scaleBand(yrs.map(String),[m.t,m.t+yrs.length*rowH]).paddingInner(.1);
  const color=d3.scaleSequential(d3.extent(cells,d=>d.value),SHARE_RAMP);
  chart.append('g').attr('class','axis heat-x').attr('transform',`translate(0,${m.t-6})`).call(d3.axisTop(x).tickSize(0).tickPadding(8)).select('.domain').remove();
  chart.append('g').attr('class','axis heat-y').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).tickSize(0).tickPadding(10)).select('.domain').remove();
  chart.selectAll('rect.cell').data(cells).join('rect').attr('class','cell').attr('x',d=>x(d.season)).attr('y',d=>y(String(d.year))).attr('width',x.bandwidth()).attr('height',y.bandwidth()).attr('fill',d=>color(d.value));
  // Every cell carries its value, so colour is never the only cue; white text on the dark cells
  chart.selectAll('text.cell-value').data(cells).join('text').attr('class','cell-value').attr('x',d=>x(d.season)+x.bandwidth()/2).attr('y',d=>y(String(d.year))+y.bandwidth()/2).attr('dy','0.35em').attr('text-anchor','middle').attr('fill',d=>d3.lab(color(d.value)).l<58?'#ffffff':COLORS.ink).text(d=>`${one(d.value)}%`);
  // The selected year: an ink outline around its row and its year in bold
  chart.append('rect').attr('class','year-outline').attr('x',m.l-3).attr('y',y(String(year))-3).attr('width',gridW+6).attr('height',y.bandwidth()+6);
  chart.selectAll('.heat-y .tick text').attr('font-weight',t=>String(t)===String(year)?700:null);
  // A11Y: one focusable row per year (11 tab stops, not 44); its label reads the four seasons; Enter or Space selects it
  const rowHits=chart.selectAll('rect.row-hit').data(yrs).join('rect').attr('class','row-hit').attr('x',0).attr('y',yr=>y(String(yr))).attr('width',m.l+gridW).attr('height',y.bandwidth()).style('cursor','pointer')
   .on('click',(event,yr)=>onYear(yr,event.currentTarget)).on('keydown',(event,yr)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onYear(yr,event.currentTarget);}});
  mark(rowHits,yr=>`${yr}: ${SEASONS.map(season=>`${season.toLowerCase()} ${one(number(cell(yr,season),'ped_share_pct'))}%`).join(', ')} pedestrian share of road injury admissions. Activate to select year.`);
  rowHits.attr('role','button').attr('aria-pressed',yr=>String(yr===year));
  const pairs=yrs.map(yr=>({year:yr,summer:cell(yr,'Summer'),winter:cell(yr,'Winter')}));
  const selected=pairs.find(d=>d.year===year);
  const gap=number(selected.winter,'ped_share_pct')-number(selected.summer,'ped_share_pct');
  const higher=pairs.filter(d=>number(d.winter,'ped_share_pct')>number(d.summer,'ped_share_pct')).length;
  const widest=pairs.reduce((best,d)=>number(d.winter,'ped_share_pct')-number(d.summer,'ped_share_pct')>number(best.winter,'ped_share_pct')-number(best.summer,'ped_share_pct')?d:best);
  document.getElementById('season-announcement').textContent=`${year}: winter ${one(number(selected.winter,'ped_share_pct'))}% vs summer ${one(number(selected.summer,'ped_share_pct'))}%, a ${one(gap)} percentage-point gap. Winter share was higher in ${higher} of ${pairs.length} years; the largest gap was in ${widest.year}.`;
  document.getElementById('season-caption').textContent='Each row is one year and each column one season; darker cells mean a larger pedestrian share. Click a row, or focus it and press Enter or Space, to select that year.';
  document.querySelector('#season-table thead').innerHTML=`<tr><th>Year</th>${SEASONS.map(season=>`<th>${season}</th>`).join('')}</tr>`;
  document.querySelector('#season-table tbody').innerHTML=yrs.map(yr=>`<tr><th>${yr}</th>${SEASONS.map(season=>`<td>${one(number(cell(yr,season),'ped_share_pct'))}%</td>`).join('')}</tr>`).join('');
  return;
 }
 const m={l:narrow?40:52,r:narrow?118:160,t:24,b:40},h=narrow?300:340;
 const chart=svg(host,'Seasonal index of admissions, pedestrians and all road injuries','Pedestrian admissions rise above their average season in winter, while all road injury admissions fall below theirs. Detailed values follow in a table.',w,h);
 const rows=SEASONS.map(season=>avg.find(d=>d.season===season));
 const x=d3.scalePoint(SEASONS,[m.l,w-m.r]).padding(.3);
 const values=rows.flatMap(d=>[number(d,'ped_index'),number(d,'all_index')]);
 const y=d3.scaleLinear([Math.min(80,d3.min(values)-5),Math.max(120,d3.max(values)+5)],[h-m.b,m.t]).nice();
 chart.append('g').attr('class','grid').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w-m.l-m.r)).tickFormat(''));
 chart.append('g').attr('class','axis').attr('transform',`translate(0,${h-m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(12));
 chart.append('g').attr('class','axis axis--no-domain').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8));
 // The average season of each series: the reference everything is read against
 chart.append('line').attr('class','ref-line').attr('x1',m.l).attr('x2',w-m.r).attr('y1',y(100)).attr('y2',y(100));
 chart.append('text').attr('class','ref-label').attr('x',m.l+6).attr('y',y(100)-8).text('Average season = 100');
 const series=[['ped_index','Pedestrians',colors.blue,showPed],['all_index','All road injuries',colors.grey,showAll]].filter(d=>d[3]);
 series.forEach(([field,label,color])=>{
  chart.append('path').datum(rows).attr('class','line').attr('stroke',color).attr('d',d3.line().x(d=>x(d.season)).y(d=>y(number(d,field))).curve(d3.curveMonotoneX));
  mark(chart.selectAll(`circle.${field}`).data(rows).join('circle').attr('class',`point ${field}`).attr('r',6).attr('cx',d=>x(d.season)).attr('cy',d=>y(number(d,field))).attr('fill',color),d=>`${d.season}: ${label} index ${one(number(d,field))}; 100 is average`);
  const last=rows[rows.length-1],winterRow=rows.find(d=>d.season==='Winter'),above=field==='ped_index';
  chart.append('text').attr('class','chart-label series-end').attr('x',x(last.season)+12).attr('y',y(number(last,field))).attr('dy','0.35em').text(label);
  chart.append('text').attr('class','value-label').attr('x',x('Winter')).attr('y',y(number(winterRow,field))+(above?-14:22)).attr('text-anchor','middle').text(one(number(winterRow,field)));
 });
 const winterRow=rows.find(d=>d.season==='Winter');
 document.getElementById('season-announcement').textContent=`Winter: pedestrians ${one(number(winterRow,'ped_index'))} versus all road injuries ${one(number(winterRow,'all_index'))}. Each index uses its own average of 100.`;
 document.getElementById('season-caption').textContent='These are relative seasonal patterns, not raw case totals. The dashed line marks an average season for each series.';
 document.querySelector('#season-table thead').innerHTML='<tr><th>Season</th><th>Pedestrian index</th><th>All road injury index</th></tr>';
 document.querySelector('#season-table tbody').innerHTML=rows.map(d=>`<tr><th>${d.season}</th><td>${one(number(d,'ped_index'))}</td><td>${one(number(d,'all_index'))}</td></tr>`).join('');
};
const winter=async()=>{
 const [avg,years]=await Promise.all([get('season_2011_2019.csv',['season','ped_index','all_index']),get('season_by_year.csv',['Calendar year','season','ped_share_pct'])]);
 const winterIndex=number(avg.find(d=>d.season==='Winter'),'ped_index');document.querySelector('[data-stat="winter-index"]').textContent=Math.round(winterIndex);document.querySelector('[data-stat="winter-diff"]').textContent=`+${Math.round(winterIndex-100)}%`;
 const state={mode:'average',year:2011,ped:true,all:true};let timer=null;
 const stop=()=>{if(timer)clearInterval(timer);timer=null;document.getElementById('play').textContent='Play';};
 const render=()=>{for(const [id,on] of [['average',state.mode==='average'],['yearly',state.mode==='year'],['ped-toggle',state.ped],['all-toggle',state.all]])document.getElementById(id).setAttribute('aria-pressed',String(on));document.getElementById('season-controls').hidden=state.mode!=='year';document.getElementById('series-controls').hidden=state.mode!=='average';document.getElementById('season-legend').innerHTML=state.mode==='year'?`<span>Lower share</span><span class="ramp" aria-hidden="true">${[0,.25,.5,.75,1].map(t=>`<i style="background:${SHARE_RAMP(t)}"></i>`).join('')}</span><span>Higher share</span><span class="reference">Pedestrian share of road-injury admissions, by year and season</span>`:'<span class="swatch pedestrian"></span><span>Pedestrians</span><span class="swatch comparison"></span><span>All road injuries</span><span class="reference">Dashed line: average season (100)</span>';document.getElementById('season-year').value=state.year;document.getElementById('season-year-value').textContent=state.year;drawSeason(avg,years,state.mode,state.year,state.ped,state.all,(yr,source)=>{const keyboardFocus=document.activeElement===source;stop();state.year=yr;render();if(keyboardFocus){const row=[...document.querySelectorAll('#season-chart rect.row-hit')].find(node=>node.__data__===yr);row?.focus({preventScroll:true});}});};
 for(const [id,mode] of [['average','average'],['yearly','year']])document.getElementById(id).addEventListener('click',()=>{stop();state.mode=mode;render();});
 document.getElementById('season-year').addEventListener('input',e=>{stop();state.year=Number(e.target.value);render();});
 for(const [id,key] of [['ped-toggle','ped'],['all-toggle','all']])document.getElementById(id).addEventListener('click',()=>{if(state[key]&&!state[key==='ped'?'all':'ped'])return;state[key]=!state[key];render();});
 document.getElementById('play').addEventListener('click',()=>{if(timer){stop();return;}if(document.body.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches){document.getElementById('season-announcement').textContent='Automatic playback is off for reduced motion. Use the year slider to step through.';return;}document.getElementById('play').textContent='Pause';timer=setInterval(()=>{state.year=state.year===2021?2011:state.year+1;render();},1100);});
 window.addEventListener('pagehide',stop);window.addEventListener('mtd-reduced-motion',stop);matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',event=>{if(event.matches)stop();});new ResizeObserver(()=>render()).observe(document.getElementById('season-chart'));render();
};
// Chart F share view (Story 4): one 10 × 10 waffle per age group, one square = 1% of that group's road-injury
// admissions, filled for the pedestrian share (rounded to whole squares; the exact share is written below), plus a grey
// waffle for all ages as the comparison. The rate view keeps its bars.
const drawWaffles=(host,rows,overallShare,highlightAge)=>{
 const w=Math.max(320,host.clientWidth),narrow=w<600;
 const items=[...rows.map(d=>({age:d['Age group'],label:AGE_LABELS[d['Age group']]||d['Age group'],share:number(d,'ped_share_of_age_pct'),ped:number(d,'ped_admissions'),all:number(d,'Hospitalisations'),color:colors.blue})),
  {age:'all',label:'All ages',share:overallShare,ped:d3.sum(rows,d=>number(d,'ped_admissions')),all:d3.sum(rows,d=>number(d,'Hospitalisations')),color:colors.grey}];
 const perRow=narrow?4:8,gap=narrow?14:20,cellGap=2,size=Math.floor((w-gap*(perRow-1))/perRow),square=(size-cellGap*9)/10,labelH=56,lines=Math.ceil(items.length/perRow),h=lines*(size+labelH)+(lines-1)*gap;
 const chart=svg(host,'Waffle charts of the pedestrian share of road injury admissions by age group, 2021',`Children aged 0–7 have the largest pedestrian share, ${one(items[0].share)}%, against ${one(overallShare)}% for all ages. One square is 1% of an age group's road injury admissions.`,w,h);
 const waffles=chart.selectAll('g.waffle').data(items,d=>d.age).join('g').attr('class','waffle').attr('transform',(d,i)=>`translate(${(i%perRow)*(size+gap)},${Math.floor(i/perRow)*(size+labelH+gap)})`).attr('opacity',d=>highlightAge&&d.age!=='all'&&d.age!==highlightAge?.35:1);
 waffles.each(function(d){
  const filled=Math.round(d.share);
  d3.select(this).selectAll('rect').data(d3.range(100)).join('rect').attr('x',i=>(i%10)*(square+cellGap)).attr('y',i=>(9-Math.floor(i/10))*(square+cellGap)).attr('width',square).attr('height',square).attr('fill',i=>i<filled?d.color:'#e2e1dd');
 });
 waffles.append('text').attr('class','waffle-value').attr('y',size+24).text(d=>`${one(d.share)}%`);
 waffles.append('text').attr('class','waffle-label').attr('y',size+44).text(d=>d.label);
 // A11Y: each waffle is one focusable mark whose label gives the counts behind the squares
 mark(waffles,d=>`${d.label}: ${d3.format(',')(d.ped)} of ${d3.format(',')(d.all)} road-injury admissions were pedestrians, ${one(d.share)}%`);
};
const young=async()=>{
 const data=await get('age_story_2021.csv',['Age group','Hospitalisations','ped_admissions','ped_share_of_age_pct','ped_admissions_per_100k']);
 if(data.length!==order.length||order.some(age=>data.filter(d=>d['Age group']===age).length!==1)||data.some(d=>number(d,'Hospitalisations')<=0))throw Error('Age groups or denominators are incomplete');
 const rows=order.map(age=>data.find(d=>d['Age group']===age)),host=document.getElementById('young-chart');
 const youngest=rows[0];document.querySelector('[data-stat="young-share"]').textContent=`${one(number(youngest,'ped_share_of_age_pct'))}%`;
 document.querySelector('#young-table tbody').innerHTML=rows.map(d=>`<tr><th>${d['Age group']}</th><td>${number(d,'ped_admissions')}</td><td>${one(number(d,'ped_share_of_age_pct'))}%</td><td>${one(number(d,'ped_admissions_per_100k'))}</td></tr>`).join('');
 const overallShare=100*d3.sum(rows,d=>number(d,'ped_admissions'))/d3.sum(rows,d=>number(d,'Hospitalisations'));let metric='share',highlightAge=new URLSearchParams(location.search).get('age');if(!order.includes(highlightAge))highlightAge=null;const draw=()=>{if(metric==='share'){drawWaffles(host,rows,overallShare,highlightAge);}else{const w=Math.max(340,host.clientWidth),h=390,m={l:66,r:20,t:30,b:54},key=metric==='share'?'ped_share_of_age_pct':'ped_admissions_per_100k',max=Math.ceil(d3.max(rows,d=>number(d,key))/5)*5;
 const chart=svg(host,'Pedestrian admissions by age',metric==='share'?'Share of all road injury admissions in each age group':'Pedestrian admission rate per 100,000 residents in each age group',w,h),x=d3.scaleBand(order,[m.l,w-m.r]).padding(.25),y=d3.scaleLinear([0,max],[h-m.b,m.t]);
 chart.append('g').attr('class','grid').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(w-m.l-m.r)).tickFormat(''));
 chart.append('g').attr('class','axis').attr('transform',`translate(0,${h-m.b})`).call(d3.axisBottom(x));chart.append('g').attr('class','axis').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(v=>metric==='share'?`${v}%`:v));
 if(metric==='share'){chart.append('line').attr('x1',m.l).attr('x2',w-m.r).attr('y1',y(overallShare)).attr('y2',y(overallShare)).attr('stroke',COLORS.ink).attr('stroke-width',1.5).attr('stroke-dasharray','5,4');chart.append('text').attr('x',w-m.r).attr('y',y(overallShare)-8).attr('text-anchor','end').attr('font-size',12).attr('fill',COLORS.ink2).text(`All ages ${one(overallShare)}%`);}
 mark(chart.selectAll('path.age').data(rows,d=>d['Age group']).join('path').attr('class','age').attr('d',d=>barPathVertical(x(d['Age group']),y(number(d,key)),x.bandwidth(),y(0)-y(number(d,key)))).attr('fill',colors.blue).attr('opacity',d=>highlightAge && d['Age group']!==highlightAge?.35:1),d=>metric==='share'?`Age ${d['Age group']}: ${number(d,'ped_admissions')} of ${number(d,'Hospitalisations')} road-injury admissions were pedestrians, ${one(number(d,key))}%`:`Age ${d['Age group']}: ${one(number(d,key))} pedestrian admissions per 100,000 residents`);
 }const young=rows.find(d=>d['Age group']==='0-7');document.getElementById('young-announcement').textContent=metric==='share'?`Among ages 0–7, ${one(number(young,'ped_share_of_age_pct'))}% of road-injury admissions involved pedestrians, compared with ${one(overallShare)}% across all ages.`:`The highest admission rate is ${one(d3.max(rows,d=>number(d,'ped_admissions_per_100k')))} per 100,000 residents; this does not adjust for time spent walking.`;
 document.getElementById('young-caption').textContent=metric==='share'?'The percentage is within each age group: pedestrian admissions divided by all road-injury admissions in that age group.':'The rate uses the age-group population as denominator. It does not measure risk per journey or kilometre walked.';
 for(const [id,pressed] of [['share',metric==='share'],['rate',metric==='rate']])document.getElementById(id).setAttribute('aria-pressed',String(pressed));
 };for(const id of ['share','rate'])document.getElementById(id).addEventListener('click',()=>{metric=id;draw();});
 document.addEventListener('agechange',e=>{highlightAge=e.detail?.ageGroup||null;draw();});new ResizeObserver(draw).observe(host);draw();
};
// Beds-freed calculator (task 2.10): the group's 2021 pedestrian bed days ÷ 365 × the cut, shown as a ward of beds in
// which the freed beds empty out as the slider moves
const calculator=async()=>{
 const rows=await get('age_story_2021.csv',['Age group','ped_bed_days']);
 const groups={all:null,older:['65-74','75+'],under40:['0-7','8-16','17-25','26-39']};
 const total=group=>d3.sum(rows.filter(d=>!groups[group]||groups[group].includes(d['Age group'])),d=>number(d,'ped_bed_days'));
 const ward=d3.select('#calc-ward');
 const drawWard=(beds,freed)=>{
  // A11Y: the ward is a picture of the sentence in the result line, so it has a short text alternative
  const w=Math.max(240,Math.floor(ward.node().getBoundingClientRect().width)),columns=w<500?10:16,gap=w<500?5:7,size=Math.floor((w-gap*(columns-1))/columns),count=Math.ceil(beds),rowsN=Math.ceil(count/columns);
  const svg=ward.selectAll('svg').data([null]).join('svg').attr('width',w).attr('height',rowsN*(size+gap)-gap).attr('role','img').attr('aria-label',`${Math.round(beds)} beds filled every day; about ${Math.round(freed)} of them would be freed`);
  svg.selectAll('rect').data(d3.range(count),i=>i).join('rect').attr('x',i=>(i%columns)*(size+gap)).attr('y',i=>Math.floor(i/columns)*(size+gap)).attr('width',size).attr('height',size)
   .attr('class',i=>i>=count-Math.round(freed)?'calc-bed is-freed':'calc-bed');
 };
 const render=()=>{
  const cut=Number(document.getElementById('cut').value),group=document.getElementById('group').value,days=total(group),beds=days/365,freed=beds*cut/100;
  document.getElementById('cut-label').textContent=`${cut}%`;
  document.getElementById('calculator-result').textContent=`Equivalent to about ${Math.round(freed)} fewer occupied beds per day`;
  document.getElementById('baseline-days').textContent=`${Math.round(days).toLocaleString('en-AU')} bed days · ${Math.round(beds)} beds a day`;
  document.getElementById('remaining-days').textContent=`${Math.round(days*(1-cut/100)).toLocaleString('en-AU')} bed days · ${Math.round(beds-freed)} beds a day`;
  drawWard(beds,freed);
 };
 document.getElementById('cut').addEventListener('input',render);document.getElementById('group').addEventListener('change',render);
 new ResizeObserver(render).observe(ward.node());render();
};
// A11Y: the same exact values appear on pointer hover and keyboard focus; Escape dismisses the tooltip.
function initChartTooltips(){
 const tip=document.createElement('div');tip.className='chart-tooltip';tip.id='chart-tooltip';tip.setAttribute('role','tooltip');tip.hidden=true;document.body.append(tip);
 let hideTimer;const hide=()=>{clearTimeout(hideTimer);tip.hidden=true;};
 const show=mark=>{clearTimeout(hideTimer);const label=mark.getAttribute('aria-label');if(!label)return;tip.textContent=label;tip.hidden=false;const rect=mark.getBoundingClientRect(),height=tip.offsetHeight;tip.style.left=`${Math.max(12,Math.min(rect.left,innerWidth-tip.offsetWidth-12))}px`;tip.style.top=`${rect.bottom+height+12<innerHeight?rect.bottom+8:Math.max(12,rect.top-height-8)}px`;};
 const hit=target=>target?.closest?.('.chart [tabindex]');
 document.addEventListener('pointerover',event=>{const node=hit(event.target);if(node)show(node);});
 document.addEventListener('pointerout',event=>{const node=hit(event.target);if(node&&!tip.contains(event.relatedTarget))hideTimer=setTimeout(()=>{if(!tip.matches(':hover')&&!hit(document.activeElement))hide();},180);});
 document.addEventListener('focusin',event=>{const node=hit(event.target);if(node)show(node);});
 document.addEventListener('focusout',event=>{if(hit(event.target))hide();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!tip.hidden){hide();event.preventDefault();}});
 tip.addEventListener('pointerenter',()=>clearTimeout(hideTimer));
 tip.addEventListener('pointerleave',()=>{if(!hit(document.activeElement))hide();});
 window.addEventListener('scroll',hide,{passive:true});
}
initChartTooltips();
// A11Y: preference controls use native checkboxes, visible focus, Escape dismissal and focus return.
function initAccessibility() {
 const trigger=document.getElementById('access-trigger'),panel=document.getElementById('access-panel');
 if(!trigger||!panel)return;
 const settings={large:document.getElementById('access-large'),contrast:document.getElementById('access-contrast'),motion:document.getElementById('access-motion')};
 const apply=()=>{
  document.body.classList.toggle('large-text',settings.large.checked);
  document.body.classList.toggle('high-contrast',settings.contrast.checked);
  document.body.classList.toggle('reduce-motion',settings.motion.checked);
  if(settings.motion.checked)window.dispatchEvent(new Event('mtd-reduced-motion'));
  try {localStorage.setItem('mtd-accessibility',JSON.stringify(Object.fromEntries(Object.entries(settings).map(([key,input])=>[key,input.checked]))));} catch (_) { /* Storage can be disabled in private browsing. */ }
  document.getElementById('access-status').textContent='Reading preferences updated.';
 };
 try {const stored=JSON.parse(localStorage.getItem('mtd-accessibility')||'{}');for(const [key,input] of Object.entries(settings))input.checked=!!stored[key];} catch (_) { /* Use defaults when storage is unavailable. */ }
 apply();
 const close=(returnFocus=false)=>{panel.hidden=true;trigger.setAttribute('aria-expanded','false');if(returnFocus)trigger.focus();};
 trigger.addEventListener('click',()=>{const opening=panel.hidden;panel.hidden=!opening;trigger.setAttribute('aria-expanded',String(opening));if(opening){trigger.classList.remove('tooltip-dismissed');settings.large.focus();}else trigger.focus();});
 document.getElementById('access-close').addEventListener('click',()=>close(true));
 document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if(!panel.hidden){event.preventDefault();close(true);}else if(document.activeElement===trigger){event.preventDefault();trigger.classList.add('tooltip-dismissed');}});
 trigger.addEventListener('blur',()=>trigger.classList.remove('tooltip-dismissed'));
 trigger.addEventListener('pointerleave',()=>trigger.classList.remove('tooltip-dismissed'));
 document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!trigger.contains(event.target))close();});
 document.addEventListener('focusin',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!trigger.contains(event.target))close();});
 for(const input of Object.values(settings))input.addEventListener('change',apply);
 document.getElementById('access-reset').addEventListener('click',()=>{for(const input of Object.values(settings))input.checked=false;apply();settings.large.focus();});
 document.getElementById('access-table').addEventListener('click',()=>{const details=document.querySelector('.panel details');if(!details)return;details.open=true;close();details.querySelector('summary').focus();details.scrollIntoView({block:'nearest',behavior:'auto'});});
}
const page=document.body.dataset.page;const run=page==='story-winter'?winter:page==='story-young'?young:page==='what-can-be-done'?calculator:null;
if(run)run().catch(e=>{console.error(e);document.getElementById('error').hidden=false;});
})();
