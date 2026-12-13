import fs from 'node:fs/promises';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const d=JSON.parse(await fs.readFile('reports/inputs.json','utf8'));
const book=Workbook.create(), font={name:'Helvetica Neue',size:10,color:'#233B50'};
const date=x=>Date.parse(x.replace(' ','T')+(x.length===10?'T00:00:00':'')+'Z')/86400000+25569;
function sheet(name,title,headers,widths,rows){
 const s=book.worksheets.add(name),r=a=>s.getRange(a),end=String.fromCharCode(65+headers.length);
 s.showGridLines=false;
 r('A1').format.columnWidth=2.83203125;
 widths.forEach((w,i)=>s.getCell(4,i+1).format.columnWidth=w);
 const area=r('A2:'+end+(rows.length+5));
 area.format.font=font;area.format.verticalAlignment='center';area.format.rowHeight=14;
 r('B2').values=[[title]];r('B3').values=[[name]];
 r('B2:'+end+'2').format.borders={bottom:{style:'thin',color:'#B6CDD9'}};
 r('B2').format.font={...font,size:14,bold:true};r('B2').format.rowHeight=23;
 r('A5').values=[['x']];r('A5').format.font={...font,color:'#CCDDE5'};
 const h=r('B5:'+end+'5');h.values=[headers];h.format.fill='#F2F2F2';h.format.horizontalAlignment='center';h.format.font={...font,bold:true};
 s.getRangeByIndexes(5,1,rows.length,headers.length).values=rows;
 if(rows.length>25)s.freezePanes.freezeRows(5);
 return r
}
let review=sheet('复盘','纽约 Uber 异常行程复盘，2025 年 1 月 6 至 19 日',
['排查主题','原文件行号（从零起）','证据','建议协作方','下一步核查'],[23,23,42,19,43],[
['机场零点长等待','7686422','司机到达前已等 38 分 18 秒','机场运营','核对派单时间、司机轨迹与入口排队记录'],
['负基础车费','3409924','行程 1.97 英里，基础车费为负','计价团队','查原始账单、调整项和退款流水'],
['提前上车','3093398','上车比请求时间早 5 分 47 秒','数据团队','先核查预约字段，再决定是否更正']]);
review('B10').values=[['原文件行号仅用于定位 NYC TLC 当月 Parquet 中的记录。三个案例均待核实。']];
const airport=sheet('机场对照','JFK 机场周一零点至一点的请求',
['日期','有效行程','超过 15 分钟','超时率','P90 分钟','到达时间可用','到达前中位分钟','到达后中位分钟'],[17,15,17,14,14,17,19,19],d.airport.map(a=>[date(a.service_date),a.valid,a.late,null,a.p90_min,a.usable_arrivals,a.before_min,a.after_min]));
airport('B6:B7').setNumberFormat('yyyy-mm-dd');airport('E6:E7').formulas=[6,7].map(i=>['=IFERROR(D'+i+'/C'+i+',"n.a.")']);airport('E6:E7').setNumberFormat('0.00%');airport('F6:F7').setNumberFormat('0.00');airport('H6:I7').setNumberFormat('0.00');
const zones=sheet('区域','上车区域的等待风险，按超时行程量排序',['上车区域','有效行程','超时行程','超时率','平均分钟','P90 分钟'],[34,16,16,15,15,15],d.risk.map(a=>[a.pickup_zone,a.valid,a.late,null,a.avg_min,a.p90_min]));
zones('C6:D8').setNumberFormat('#,##0');zones('E6:E8').formulas=[6,7,8].map(i=>['=IFERROR(D'+i+'/C'+i+',"n.a.")']);zones('E6:E8').setNumberFormat('0.00%');zones('F6:G8').setNumberFormat('0.00');
let ev=sheet('明细','案例原始时间与费用，纽约当地时间',['原文件行号','上车区域','请求时间','司机到达','上车时间','下车时间','英里','基础车费 ($)'],[17,31,25,25,25,25,11,16],d.examples.map(a=>[String(a.file_row_number),a.pickup_zone,...[a.request_datetime,a.on_scene_datetime,a.pickup_datetime,a.dropoff_datetime].map(date),a.trip_miles,a.base_passenger_fare]));
ev('D6:G8').setNumberFormat('yyyy-mm-dd hh:mm:ss');ev('H6:I8').setNumberFormat('0.00');
const quality=sheet('质量','抽取样本的规则命中情况，同一行程可命中多条规则',['检查项','行程数','占抽取样本'],[34,19,19],d.quality_report.map(a=>[a.check,a.rows,null]));
quality('C6:C22').setNumberFormat('#,##0');quality('D6:D22').formulas=d.quality_report.map((a,i)=>['=IFERROR(C'+(i+6)+'/C$6,"n.a.")']);quality('D6:D22').setNumberFormat('0.000%');
const hourly=sheet('分时','按请求日期、上车区域与小时汇总',['日期','上车区域','小时','有效行程','超时行程'],[16,34,12,16,16],d.hourly.map(([day,...row])=>[date(day),...row]));
hourly('B6:B1013').setNumberFormat('yyyy-mm-dd');
book.recalculate();
console.log((await book.inspect({kind:'region',sheetId:'区域',range:'B6:G8',maxChars:400})).ndjson);
console.log((await book.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME|#N/A',options:{useRegex:true,maxResults:5}})).ndjson);
for (const [i,name] of ['复盘','机场对照','区域','明细','质量','分时'].entries()){
 const b=await book.render({sheetName:name,range:['A1:F11','A1:I8','A1:G9','A1:I9','A1:D22','A1:F10'][i],scale:.85,format:'png'});
 await fs.writeFile('.deps/'+i+'.png',new Uint8Array(await b.arrayBuffer()));
}
await (await SpreadsheetFile.exportXlsx(book)).save('reports/case_review.xlsx');
