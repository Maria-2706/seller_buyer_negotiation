const $ = (s)=>document.querySelector(s);
const logEl = $("#log");
const trainStats = $("#trainStats");
const outcome = $("#outcome");

function say(who, text){
  const li = document.createElement("li");
  li.className = "item";
  li.innerHTML = `<span class="who">${who}</span> ${text}`;
  logEl.appendChild(li);
  logEl.scrollTop = logEl.scrollHeight;
}

function currency(v){ return `₹${v.toFixed(0)}`; }
function clamp(v,min,max){ return Math.min(Math.max(v,min),max); }
function randn(){ let u=0,v=0; while(u===0)u=Math.random(); while(v===0)v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }

const Strat = {
  diplomat: {buyerStep:.25, sellerStep:.25, buyer:(p)=>`Proposing ${currency(p)} per kg to keep it fair.`, seller:(p)=>`Counter at ${currency(p)} per kg aiming for win-win.`},
  aggressive: {buyerStep:.15, sellerStep:.35, buyer:(p)=>`Best offer ${currency(p)} per kg.`, seller:(p)=>`Firm at ${currency(p)} per kg.`},
  analyst: {buyerStep:.35, sellerStep:.35, buyer:(p,c)=>`Given market ${currency(c.market)}, ${currency(p)} per kg is justified.`, seller:(p,c)=>`Costs point to ${currency(p)} per kg vs market ${currency(c.market)}.`},
  wildcard: {buyerStep:.40, sellerStep:.30, buyer:(p)=>`Creative proposal: ${currency(p)} per kg.`, seller:(p)=>`How about ${currency(p)} per kg with a small perk.`},
};

let beliefs = null;

function trainAgent({market, runs, variability}){
  const disc=[], prem=[];
  const sd = Math.max(0.02, 0.12*variability);
  const meanB = 0.07, meanS = 0.08;
  for (let i=0;i<runs;i++){
    const d = clamp(meanB + randn()*sd, 0, 0.30);
    const p = clamp(meanS + randn()*sd, 0, 0.35);
    disc.push(d); prem.push(p);
  }
  const avg = a => a.reduce((x,y)=>x+y,0)/a.length;
  const sdv = a => { const m=avg(a); return Math.sqrt(avg(a.map(x=>(x-m)**2))); };
  beliefs = {market, buyerDiscountMean:avg(disc), buyerDiscountStd:sdv(disc), sellerPremiumMean:avg(prem), sellerPremiumStd:sdv(prem)};
  trainStats.innerHTML = [
    `Learned buyer discount ~ ${(beliefs.buyerDiscountMean*100).toFixed(1)}% (± ${(beliefs.buyerDiscountStd*100).toFixed(1)}%)`,
    `Learned seller premium ~ ${(beliefs.sellerPremiumMean*100).toFixed(1)}% (± ${(beliefs.sellerPremiumStd*100).toFixed(1)}%)`,
    `Implied deal zone around ${currency(market*(1-beliefs.buyerDiscountMean))} – ${currency(market*(1+beliefs.sellerPremiumMean))} per kg`
  ].join("<br/>");
}

function hiddenTargets(){
  const b = clamp(beliefs.buyerDiscountMean + randn()*beliefs.buyerDiscountStd, 0, 0.35);
  const s = clamp(beliefs.sellerPremiumMean + randn()*beliefs.sellerPremiumStd, 0, 0.40);
  const buyerTarget = beliefs.market*(1 - b);
  const sellerAsk   = beliefs.market*(1 + s);
  return {buyerTarget, sellerAsk};
}

function negotiate(ctx){
  logEl.innerHTML = "";
  if (!beliefs){ say("System","No training found. Please train the agent first."); return {ok:false}; }
  const strat = Strat[ctx.strategy];
  const {buyerTarget, sellerAsk} = hiddenTargets(); // kept private

  let buyerOffer = Math.min(ctx.market, buyerTarget);
  let sellerOffer = Math.max(ctx.market, sellerAsk);

  say("System", `Market reference: ${currency(ctx.market)} / kg • Strategy: ${ctx.strategy}`);

  for (let r=0; r<ctx.rounds; r++){
    say("Buyer", strat.buyer(buyerOffer, ctx));
    say("Seller", strat.seller(sellerOffer, ctx));

    const mid = (buyerOffer + sellerOffer)/2;
    const spread = sellerOffer - buyerOffer;
    if (spread <= Math.max(2, ctx.market*0.03)){
      const deal = Math.round(mid);
      say("System", `Agreement reached at ${currency(deal)} per kg.`);
      const dBuyer = Math.abs(deal - buyerTarget);
      const dSeller = Math.abs(sellerAsk - deal);
      const winner = dBuyer < dSeller ? "Buyer" : (dSeller < dBuyer ? "Seller" : "Tie");
      return {ok:true, price:deal, winner};
    }
    buyerOffer = Math.min(buyerOffer + Math.max(1,(ctx.market - buyerOffer)*strat.buyerStep), ctx.market);
    sellerOffer = Math.max(sellerOffer - Math.max(1,(sellerOffer - ctx.market)*strat.sellerStep), ctx.market);
  }
  say("System","No agreement within the allotted rounds.");
  return {ok:false};
}

function runTraining(){
  const market = parseFloat($("#market").value);
  const runs = parseInt($("#trainRuns").value,10);
  const variability = parseFloat($("#variability").value);
  trainAgent({market, runs, variability});
}

function runNegotiation(){
  outcome.innerHTML = "";
  const ctx = {
    product: $("#product").value.trim() || "product",
    qty: parseFloat($("#qty").value),
    market: parseFloat($("#market").value),
    rounds: parseInt($("#rounds").value,10),
    strategy: $("#strategy").value
  };
  const res = negotiate(ctx);
  if (res.ok){
    const total = Math.round(res.price * ctx.qty);
    outcome.innerHTML = `<span class="ok">Winner: ${res.winner}. Final: ${currency(res.price)} / kg • Qty: ${ctx.qty}kg • Total: ${currency(total)}</span>`;
  } else {
    outcome.innerHTML = `<span class="no">Outcome: No deal.</span>`;
  }
}

$("#trainBtn").addEventListener("click", runTraining);
$("#negotiateBtn").addEventListener("click", runNegotiation);
window.addEventListener("load", ()=>{ runTraining(); runNegotiation(); });
