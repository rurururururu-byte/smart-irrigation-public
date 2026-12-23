echarts.registerTheme('agriculture',{
 textStyle:{color:'#bbd5d7'},legend:{textStyle:{color:'#d5ebe8'}},
 tooltip:{backgroundColor:'#0c252df5',borderColor:'#406267',textStyle:{color:'#e8f8f6'},confine:true},
 ...Object.fromEntries(['categoryAxis','valueAxis','timeAxis'].map(type=>[type,{
  axisLabel:{color:'#adcbcf'},axisLine:{lineStyle:{color:'#44636b'}},
  splitLine:{lineStyle:{color:'#29464e'}},nameTextStyle:{color:'#c3dedc'}
 }]))
});
