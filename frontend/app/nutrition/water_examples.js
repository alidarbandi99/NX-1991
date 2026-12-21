// Anonymous source assays, mg/L. N–NO3 is reported as N, the editor accepts NO3.
// EC and pH describe the original sample only. Trace and censored values stay
// in the source note and are never inserted as measured zero or detection limits.
export const waterExamples = [
  { id:"21666", kind:"hydroExample", ph:"6.00", ec:"0.48", nitrateN:3.9, note:"N–NH₃ Trace · Mn <0.01",
    ions:{Ca:30,Mg:14.4,Na:57.5,Cl:46.2,CO3:0,HCO3:73.2,SO4:125,P:0.01,K:2.3,Fe:0.012,Zn:0.017,Cu:0.003,B:0.60} },
  { id:"20885", kind:"hydroExample", ph:"7.15", ec:"0.97", nitrateN:0.28, note:"N–NH₃ Trace",
    ions:{Ca:60,Mg:31.2,Na:131,Cl:188,CO3:0,HCO3:73.2,SO4:202,P:0.002,K:3.4,Fe:0.120,Zn:0.059,Mn:0.004,Cu:0.009,B:0.49} },
  { id:"211667", kind:"salineExample", ph:"6.85", ec:"2.10", nitrateN:16.8, note:"N–NH₃ Trace · Mn <0.01",
    ions:{Ca:220,Mg:81.6,Na:288,Cl:227,CO3:0,HCO3:305,SO4:907,P:0.040,K:11,Fe:0.057,Zn:0.438,Cu:0.004,B:0.91} },
];

export function exampleProfile(example,t) {
  return {name:t(example.kind)+" · "+example.id,osmosis_percent:0,
    mg_per_l:{...example.ions,NO3:example.nitrateN*62.0049/14.0067}};
}
