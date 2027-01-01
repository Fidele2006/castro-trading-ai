export type ForexCandle = {
  time: number; open: number; high: number; low: number; close: number; volume: number;
};

export type ForexReading = {
  trend: "Tendance haussière" | "Tendance baissière" | "Consolidation / range" | "Structure indéterminée";
  pattern: string; state: string; detail: string;
  rangeHigh: number | null; rangeLow: number | null;
  structureHigh: number; structureLow: number;
  lastPrice: number; support: number; resistance: number; closedBars: number;
};

type Pivot = { index: number; price: number };
type Detection = { pattern: string; direction: "bullish" | "bearish" | "neutral"; state: string; detail: string; high: number; low: number };

function getPivots(candles: ForexCandle[], field: "high" | "low"): Pivot[] {
  const result: Pivot[] = [];
  for (let i = 2; i < candles.length - 2; i++) {
    const price = candles[i][field];
    const pivot = field === "high"
      ? price > candles[i-1].high && price > candles[i-2].high && price >= candles[i+1].high && price >= candles[i+2].high
      : price < candles[i-1].low && price < candles[i-2].low && price <= candles[i+1].low && price <= candles[i+2].low;
    if (pivot) result.push({ index: i, price });
  }
  return result;
}

function slope(points: Pivot[]): number {
  if (points.length < 2) return 0;
  const first = points[0], last = points[points.length - 1];
  return (last.price - first.price) / Math.max(1, last.index - first.index);
}
function averageRange(candles: ForexCandle[]): number {
  return candles.reduce((sum, c) => sum + c.high - c.low, 0) / Math.max(1, candles.length);
}
function makeDetection(pattern: string, direction: Detection["direction"], state: string, detail: string, high: number, low: number): Detection {
  return { pattern, direction, state, detail, high, low };
}

function detectHeadShoulders(highs: Pivot[], lows: Pivot[], close: number, tolerance: number): Detection | null {
  if (highs.length >= 3 && lows.length >= 2) {
    const h = highs.slice(-3), between = lows.filter(p => p.index > h[0].index && p.index < h[2].index);
    if (between.length >= 2) {
      const [left, head, right] = h;
      const shouldersClose = Math.abs(left.price - right.price) <= Math.max(tolerance * 2, head.price * 0.0025);
      if (head.price > left.price && head.price > right.price && shouldersClose) {
        const neckline = (between[0].price + between[between.length - 1].price) / 2;
        return makeDetection("Épaules-tête-épaules", "bearish", close < neckline ? "Cassure de la ligne de cou" : "Formation observée",
          "Trois sommets sont identifiés, avec un sommet central plus haut et des épaules de hauteur proche. La ligne de cou sert de repère structurel.",
          Math.max(left.price, head.price, right.price), neckline);
      }
    }
  }
  if (lows.length >= 3 && highs.length >= 2) {
    const l = lows.slice(-3), between = highs.filter(p => p.index > l[0].index && p.index < l[2].index);
    if (between.length >= 2) {
      const [left, head, right] = l;
      const shouldersClose = Math.abs(left.price - right.price) <= Math.max(tolerance * 2, head.price * 0.0025);
      if (head.price < left.price && head.price < right.price && shouldersClose) {
        const neckline = (between[0].price + between[between.length - 1].price) / 2;
        return makeDetection("Épaules-tête-épaules inversées", "bullish", close > neckline ? "Cassure de la ligne de cou" : "Formation observée",
          "Trois creux sont identifiés, avec un creux central plus bas et des épaules de profondeur proche. La ligne de cou sert de repère structurel.",
          neckline, Math.min(left.price, head.price, right.price));
      }
    }
  }
  return null;
}

function detectDouble(highs: Pivot[], lows: Pivot[], close: number, tolerance: number): Detection | null {
  if (highs.length >= 2) {
    const [a,b] = highs.slice(-2);
    const between = lows.filter(p => p.index > a.index && p.index < b.index);
    if (between.length && Math.abs(a.price-b.price) <= Math.max(tolerance*1.5, a.price*0.002)) {
      const neckline = Math.min(...between.map(p=>p.price));
      return makeDetection("Double sommet", "bearish", close < neckline ? "Cassure de la ligne de cou" : "Formation observée",
        "Deux sommets de hauteur proche encadrent un creux intermédiaire. Une clôture sous le creux matérialise la cassure structurelle.",
        Math.max(a.price,b.price),neckline);
    }
  }
  if (lows.length >= 2) {
    const [a,b] = lows.slice(-2);
    const between = highs.filter(p => p.index > a.index && p.index < b.index);
    if (between.length && Math.abs(a.price-b.price) <= Math.max(tolerance*1.5, a.price*0.002)) {
      const neckline = Math.max(...between.map(p=>p.price));
      return makeDetection("Double creux", "bullish", close > neckline ? "Cassure de la ligne de cou" : "Formation observée",
        "Deux creux de profondeur proche encadrent un sommet intermédiaire. Une clôture au-dessus du sommet matérialise la cassure structurelle.",
        neckline,Math.min(a.price,b.price));
    }
  }
  return null;
}

function detectConverging(highs: Pivot[], lows: Pivot[], close: number, tolerance: number): Detection | null {
  const h=highs.slice(-4), l=lows.slice(-4);
  if(h.length<3||l.length<3) return null;
  const hs=slope(h), ls=slope(l);
  const upperStart=h[0].price, upperEnd=h[h.length-1].price;
  const lowerStart=l[0].price, lowerEnd=l[l.length-1].price;
  const narrowing=upperEnd-lowerEnd < upperStart-lowerStart;
  if(!narrowing) return null;
  const flat=Math.abs(hs)<=tolerance*0.025;
  if(flat && ls>0) return makeDetection("Triangle ascendant","bullish",close>upperEnd?"Cassure haussière":"Formation observée","Résistance relativement horizontale et creux ascendants. La clôture au-dessus de la résistance est le critère de cassure.",upperEnd,lowerEnd);
  if(Math.abs(ls)<=tolerance*0.025 && hs<0) return makeDetection("Triangle descendant","bearish",close<lowerEnd?"Cassure baissière":"Formation observée","Support relativement horizontal et sommets descendants. La clôture sous le support est le critère de cassure.",upperEnd,lowerEnd);
  if(hs<0&&ls>0) return makeDetection("Triangle symétrique","neutral",close>upperEnd?"Cassure haussière":close<lowerEnd?"Cassure baissière":"Formation observée","Sommets descendants et creux ascendants convergent vers une zone d'équilibre.",upperEnd,lowerEnd);
  if(hs*ls>0) {
    const direction=hs>0?"bullish":"bearish";
    return makeDetection(hs>0?"Biseau ascendant":"Biseau descendant",direction,
      close>upperEnd?"Cassure haussière":close<lowerEnd?"Cassure baissière":"Formation observée",
      "Les deux bornes évoluent dans le même sens tout en se rapprochant. La cassure doit être confirmée par une clôture hors de la structure.",upperEnd,lowerEnd);
  }
  return null;
}

function detectFlagPennant(candles: ForexCandle[], tolerance: number): Detection | null {
  if(candles.length<45) return null;
  const impulse=candles.slice(-30,-12), consolidation=candles.slice(-12);
  const impulseMove=impulse[impulse.length-1].close-impulse[0].open;
  const impulseSize=Math.abs(impulseMove);
  const avg=averageRange(impulse);
  const high=Math.max(...consolidation.map(c=>c.high)), low=Math.min(...consolidation.map(c=>c.low));
  const width=high-low;
  if(impulseSize<avg*5 || width>impulseSize*0.65 || width<tolerance*0.5) return null;
  const ch=consolidation.map((c,i)=>({index:i,price:c.high}));
  const cl=consolidation.map((c,i)=>({index:i,price:c.low}));
  const hs=slope(ch),ls=slope(cl);
  const parallel=Math.abs(hs-ls)<=Math.max(tolerance*0.08,Math.abs(hs)*0.8+0.0000001);
  const converging=(Math.max(...ch.map(p=>p.price))-Math.min(...cl.map(p=>p.price)))>0;
  const pennant=hs<0&&ls>0;
  const flag=parallel&&!pennant;
  if(!flag&&!pennant&&!converging) return null;
  const bullish=impulseMove>0;
  const upper=high, lower=low;
  const breakout=bullish?candles[candles.length-1].close>upper:candles[candles.length-1].close<lower;
  return makeDetection(pennant?"Fanion": "Drapeau",bullish?"bullish":"bearish",breakout?"Cassure de continuation":"Consolidation après impulsion",
    "Une impulsion directionnelle est suivie d'une consolidation courte. La poursuite n'est considérée observée qu'après une clôture au-delà de la consolidation.",
    upper,lower);
}

export function analyzeForex(candles: ForexCandle[]): ForexReading {
  if(candles.length<35) throw new Error("Au moins 35 bougies clôturées sont nécessaires.");
  const last=candles[candles.length-1], recent=candles.slice(-60);
  const highs=getPivots(candles.slice(-100),"high").map(p=>({...p,index:p.index+Math.max(0,candles.length-100)}));
  const lows=getPivots(candles.slice(-100),"low").map(p=>({...p,index:p.index+Math.max(0,candles.length-100)}));
  const avg=averageRange(candles.slice(-30));
  let trend: ForexReading["trend"]="Structure indéterminée";
  if(highs.length>=2&&lows.length>=2) {
    const h1=highs[highs.length-2].price,h2=highs[highs.length-1].price;
    const l1=lows[lows.length-2].price,l2=lows[lows.length-1].price;
    if(h2>h1&&l2>l1) trend="Tendance haussière";
    else if(h2<h1&&l2<l1) trend="Tendance baissière";
  }

  const base=candles.slice(-30,-10), later=candles.slice(-10);
  const rangeHigh=Math.max(...base.map(c=>c.high)),rangeLow=Math.min(...base.map(c=>c.low));
  const height=rangeHigh-rangeLow, averageCandle=averageRange(base);
  const tolerance=Math.max(averageCandle*0.35,height*0.08);
  const upperTests=base.filter(c=>Math.abs(c.high-rangeHigh)<=tolerance).length;
  const lowerTests=base.filter(c=>Math.abs(c.low-rangeLow)<=tolerance).length;
  const horizontal=Math.abs(base[base.length-1].high-base[0].high)<=height*0.35&&Math.abs(base[base.length-1].low-base[0].low)<=height*0.35;
  const validRange=height>0&&upperTests>=2&&lowerTests>=2&&horizontal&&height>=averageCandle*2;

  let detection: Detection | null=null;
  let displayHigh:number|null=null,displayLow:number|null=null;
  if(validRange) {
    displayHigh=rangeHigh;displayLow=rangeLow;trend="Consolidation / range";
    const firstBreak=later.findIndex(c=>c.close>rangeHigh||c.close<rangeLow);
    if(firstBreak<0) detection=makeDetection("Range","neutral","Range en formation","Les clôtures restent dans les bornes observées. La zone est suivie indépendamment des autres figures.",rangeHigh,rangeLow);
    else {
      const breakout=later[firstBreak],bullish=breakout.close>rangeHigh,after=later.slice(firstBreak+1);
      const invalid=after.some(c=>bullish?c.close<rangeLow:c.close>rangeHigh);
      const reentry=after.some(c=>c.close>=rangeLow&&c.close<=rangeHigh);
      detection=makeDetection(bullish?"Cassure haussière du range":"Cassure baissière du range",bullish?"bullish":"bearish",
        invalid?"Structure invalidée":reentry?"Réintégration du range":"Cassure observée",
        invalid?"Le prix a franchi la borne opposée du range.":reentry?"Le prix a clôturé de nouveau dans l'ancienne zone. Ce retour n'est pas automatiquement une invalidation.":"Une clôture est sortie de la zone. Une cassure isolée ne garantit pas sa poursuite.",rangeHigh,rangeLow);
    }
  } else {
    detection=detectHeadShoulders(highs,lows,last.close,avg)
      ??detectDouble(highs,lows,last.close,avg)
      ??detectConverging(highs,lows,last.close,avg)
      ??detectFlagPennant(candles,avg);
    if(!detection&&trend!=="Structure indéterminée") {
      detection=makeDetection(trend,trend==="Tendance haussière"?"bullish":"bearish","Structure directionnelle observée",
        "Lecture fondée sur la succession récente des sommets et des creux, sans indicateur technique.",
        Math.max(...recent.map(c=>c.high)),Math.min(...recent.map(c=>c.low)));
    }
  }
  if(!detection) detection=makeDetection("Aucune figure confirmée","neutral","En observation",
    "Le moteur attend une structure de prix suffisamment claire. Une absence de détection ne signifie pas qu'aucune figure n'existe.",
    Math.max(...recent.map(c=>c.high)),Math.min(...recent.map(c=>c.low)));

  if(detection.pattern.includes("Triangle")||detection.pattern.includes("Biseau")||detection.pattern==="Drapeau"||detection.pattern==="Fanion") {
    if(detection.state==="Cassure haussière"||detection.state==="Cassure de continuation"&&detection.direction==="bullish") trend="Tendance haussière";
    if(detection.state==="Cassure baissière"||detection.state==="Cassure de continuation"&&detection.direction==="bearish") trend="Tendance baissière";
  }
  return {
    trend,pattern:detection.pattern,state:detection.state,detail:detection.detail,
    rangeHigh:displayHigh,rangeLow:displayLow,structureHigh:detection.high,structureLow:detection.low,lastPrice:last.close,
    support:Math.min(...recent.map(c=>c.low)),resistance:Math.max(...recent.map(c=>c.high)),closedBars:candles.length
  };
}
