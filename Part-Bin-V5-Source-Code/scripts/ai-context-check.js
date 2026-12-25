/* Parts Bin — AI context privacy check (V5).
   Paste into the devtools console of a running Parts Bin (or the web/ preview).
   It plants a tracking number, API key and PIN, builds the exact context the
   assistant sends to a cloud provider (aiContext() in 20-ai.js), and checks none
   of them appear. Your real data is put back afterwards. */
(function(){
  const saved=JSON.stringify({orders:state.orders,settings:state.settings});
  try{
    state.orders=[{id:"zz",name:"Canary order",tracking:"CANARY-TRACK-99",items:[{name:"x",qty:1,lcsc:"C1"}],status:"pending"}];
    state.settings.pin="9876";
    state.settings.ai=Object.assign({},state.settings.ai||{},{apiKey:"sk-CANARY-KEY"});
    const c=aiContext();
    const leaks=["CANARY-TRACK-99","sk-CANARY-KEY","9876","Canary order"].filter(s=>c.includes(s));
    console.log(leaks.length?("FAIL — the AI context contains: "+leaks.join(", ")):"PASS — no tracking number, order, API key or PIN in the AI context");
  }finally{
    const s=JSON.parse(saved);state.orders=s.orders;state.settings=s.settings;
  }
})();
