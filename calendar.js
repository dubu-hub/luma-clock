'use strict';
// Gregorian/lunar conversion from the Hong Kong Observatory annual tables:
// https://www.hko.gov.hk/en/gts/time/calendar/text/files/T2027e.txt (replace year).
// [New Year MMDD, leap month or 0, intervals between month starts (0=29, 1=30),
//  Qingming in April, winter solstice in December]. 2019 covers early January 2020.
const LumaCalendar = (() => {
  const years = {
    2019: [205, 0, '10101001001', 5, 22],
    2020: [125, 4, '011101001010', 4, 21],
    2021: [212, 0, '01101010101', 4, 21],
    2022: [201, 0, '10101101010', 5, 22],
    2023: [122, 2, '010011011010', 5, 22],
    2024: [210, 0, '01001011011', 4, 21],
    2025: [129, 6, '101001010111', 4, 21],
    2026: [217, 0, '10100100111', 5, 22],
    2027: [206, 0, '11010010011', 5, 22],
    2028: [126, 5, '111010010011', 4, 21],
    2029: [213, 0, '11010101001', 4, 21],
    2030: [203, 0, '01011010101', 5, 22],
    2031: [123, 3, '011010110101', 5, 22],
    2032: [211, 0, '10010110110', 4, 21],
    2033: [131, 11, '010010101110', 4, 21],
    2034: [219, 0, '01001010110', 5, 22],
    2035: [208, 0, '10100100110', 5, 22],
    2036: [128, 6, '110100100101', 4, 21],
    2037: [215, 0, '11010010010', 4, 21],
    2038: [204, 0, '11010101001', 5, 22],
    2039: [124, 5, '110110101010', 5, 22],
    2040: [212, 0, '10110101101', 4, 21],
    2041: [201, 0, '01010110110', 4, 21],
    2042: [122, 2, '010010101101', 4, 22],
    2043: [210, 0, '01001001101', 5, 22],
    2044: [130, 7, '101001001011', 4, 21],
    2045: [217, 0, '10100100101', 4, 21],
    2046: [206, 0, '10101010010', 4, 22],
    2047: [126, 5, '101101010010', 5, 22],
    2048: [214, 0, '01101101001', 4, 21],
    2049: [202, 0, '10101101101', 4, 21],
    2050: [123, 3, '010101011011', 4, 22],
    2051: [211, 0, '10010011011', 5, 22],
    2052: [201, 8, '010010010111', 4, 21],
    2053: [219, 0, '01001001011', 4, 21],
    2054: [208, 0, '01100100101', 4, 22],
    2055: [128, 6, '011010100101', 5, 22],
    2056: [215, 0, '11101010010', 4, 21],
    2057: [204, 0, '01101010101', 4, 21],
    2058: [124, 4, '101010110110', 4, 21],
    2059: [212, 0, '10101010111', 5, 22],
    2060: [202, 0, '10010010111', 4, 21],
    2061: [121, 3, '110010010111', 4, 21],
    2062: [209, 0, '11001001011', 4, 21],
    2063: [129, 7, '110101001010', 5, 22],
    2064: [217, 0, '11010100101', 4, 21],
    2065: [205, 0, '11011010010', 4, 21],
    2066: [126, 5, '010110101010', 4, 21],
    2067: [214, 0, '01010110101', 5, 22],
    2068: [203, 0, '10100110110', 4, 21],
    2069: [123, 4, '010100101110', 4, 21],
    2070: [211, 0, '01010010110', 4, 21],
    2071: [131, 8, '101010010101', 5, 22],
    2072: [219, 0, '10101001010', 4, 21],
    2073: [207, 0, '10110100101', 4, 21],
    2074: [127, 6, '101101010101', 4, 21],
    2075: [215, 0, '10101101010', 4, 22],
    2076: [205, 0, '01010101101', 4, 21],
    2077: [124, 4, '101001011101', 4, 21],
    2078: [212, 0, '10100101101', 4, 21],
    2079: [202, 0, '01010010101', 4, 22],
    2080: [122, 3, '101010010011', 4, 21],
    2081: [209, 0, '01101001001', 4, 21],
    2082: [129, 7, '011100101001', 4, 21],
    2083: [217, 0, '01101010101', 4, 22],
    2084: [206, 0, '10101101010', 4, 21],
    2085: [126, 5, '010011011010', 4, 21],
    2086: [214, 0, '01001011011', 4, 21],
    2087: [203, 0, '10100101011', 4, 22],
    2088: [124, 4, '010100100111', 4, 21],
    2089: [210, 0, '11010001011', 4, 21],
    2090: [130, 8, '111010010011', 4, 21],
    2091: [218, 0, '11010101001', 4, 21],
    2092: [207, 0, '11011010101', 4, 21],
    2093: [127, 6, '011010110101', 4, 21],
    2094: [215, 0, '01010110110', 4, 21],
    2095: [205, 0, '01001010111', 4, 21],
    2096: [125, 4, '101001001110', 4, 21],
    2097: [212, 0, '10100010110', 4, 21],
    2098: [201, 0, '11010001010', 4, 21],
    2099: [121, 2, '110110010010', 4, 21],
    2100: [209, 0, '11010101001', 5, 22]
  };
  // A day number is a local calendar date, not an instant. Use UTC arithmetic
  // on its components so changing the clock for DST never skips a date.
  const MS = 86400000;
  const day = (year,month,date) => Date.UTC(year,month-1,date)/MS;
  const today = now => day(now.getFullYear(),now.getMonth()+1,now.getDate());
  const iso = date => new Date(date*MS).toISOString().slice(0,10);
  function parse(text) {
    if (!/^\d{4}-\d\d-\d\d$/.test(text)) return null;
    const date = day(...text.split('-').map(Number));
    return iso(date) === text ? date : null;
  }
  function midnight(date) {
    const d = new Date(date*MS);
    return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()).getTime();
  }
  function pretty(date,full=false) {
    const d = new Date(date*MS);
    return (full ? d.getUTCFullYear()+'年' : '') + (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日';
  }
  const months = {};
  for (const [key,[first,leap,lengths]] of Object.entries(years)) {
    let start = day(+key,Math.floor(first/100),first%100);
    const list = months[key] = [];
    for (let i=0;i<=lengths.length;i++) {
      list.push({start,month:leap && i>=leap ? i : i+1,leap:i===leap && leap!==0});
      if (i<lengths.length) start += 29+Number(lengths[i]);
    }
  }
  const numbers = '一二三四五六七八九十';
  const monthNames = '正 二 三 四 五 六 七 八 九 十 十一 腊'.split(' ');
  function lunar(date) {
    const year = new Date(date*MS).getUTCFullYear();
    if (year<2020 || year>2100) return '';
    const list = date<months[year][0].start ? months[year-1] : months[year];
    const m = list.filter(item=>item.start<=date).pop();
    const n = date-m.start+1;
    const name = n===20 ? '二十' : n===30 ? '三十' : '初十廿'[Math.floor((n-1)/10)]+numbers[(n-1)%10];
    return '农历'+(m.leap ? '闰' : '')+monthNames[m.month-1]+'月'+name;
  }
  const fixed = [['元旦',1,1],['情人节',2,14],['妇女节',3,8],['劳动节',5,1],['青年节',5,4],
    ['儿童节',6,1],['教师节',9,10],['国庆节',10,1],['圣诞节',12,25]];
  const traditional = [['除夕',1,0],['春节',1,1],['元宵节',1,15],['端午节',5,5],
    ['七夕',7,7],['中秋节',8,15],['重阳节',9,9]];
  function upcoming(date) {
    const year = new Date(date*MS).getUTCFullYear();
    const next = new Map();
    function add(name,target) {
      if (target>=date && !next.has(name)) next.set(name,{name,date:target});
    }
    for (const y of [year,year+1]) {
      for (const [name,m,d] of fixed) add(name,day(y,m,d));
      if (y<2020 || !years[y]) continue;
      for (const [name,m,d] of traditional) {
        // A festival belongs to the regular month, never its leap duplicate.
        add(name,months[y].find(item=>item.month===m && !item.leap).start+d-1);
      }
      add('清明节',day(y,4,years[y][3]));
      add('冬至',day(y,12,years[y][4]));
    }
    return [...next.values()].sort((a,b)=>a.date-b.date);
  }
  return {today,parse,iso,midnight,pretty,lunar,upcoming};
})();
