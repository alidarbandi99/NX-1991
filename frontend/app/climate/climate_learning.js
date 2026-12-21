// One-step, per-station ARX model. All predictors are known at observation time.
// Train only on the continuous tail, evaluate chronologically against persistence
// and last-slope extrapolation. The exported coefficients run without a library.
const finite=Number.isFinite;
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const limits={air_temp_c:[-40,70],rh_percent:[0,100],leaf_temp_c:[-40,70],
  rootzone_temp_c:[-40,70],rootzone_vwc_percent:[0,100],co2_ppm:[0,10000]};
const features={
  air_temp_c:["outside_temp_c","outside_radiation_w_m2","rh_percent"],
  rh_percent:["air_temp_c","outside_rh_percent","outside_temp_c"],
  leaf_temp_c:["air_temp_c","rh_percent","outside_radiation_w_m2"],
  co2_ppm:["outside_co2_ppm","ppfd_umol_m2_s","air_temp_c"],
  rootzone_temp_c:["air_temp_c","rootzone_vwc_percent"],
  rootzone_vwc_percent:["air_temp_c","rh_percent","rootzone_temp_c"]
};
function fit(samples){
  const center=samples[0].x.map((_,i)=>mean(samples.map(s=>s.x[i])));
  const scale=center.map((m,i)=>Math.sqrt(mean(samples.map(s=>(s.x[i]-m)**2)))||1);
  const offset=mean(samples.map(s=>s.y));
  const z=samples.map(s=>s.x.map((v,i)=>(v-center[i])/scale[i]));
  const a=center.map((_,i)=>[
    ...center.map((_,j)=>z.reduce((v,x)=>v+x[i]*x[j],Number(i===j))),
    z.reduce((v,x,k)=>v+x[i]*(samples[k].y-offset),0)
  ]);
  // X'X + I is positive definite. Solve this small regularized system in place.
  for(let i=0;i<a.length;i++){
    const pivot=a[i][i];
    if(!(pivot>0))return null;
    a[i]=a[i].map(v=>v/pivot);
    for(let j=0;j<a.length;j++)if(j!==i){
      const factor=a[j][i];
      a[j]=a[j].map((v,k)=>v-factor*a[i][k]);
    }
  }
  const weights=a.map((row,i)=>row.at(-1)/scale[i]);
  return {weights,bias:offset-dot(weights,center)};
}
export const predictDelta=(model,values)=>model.bias+dot(model.weights,values);
export function learnClimate(points,key){
  if(!features[key]||points.length<32)return null;
  const tail=points.slice(-144);
  const last=tail.at(-1)[1].reading;
  const step=(tail.at(-1)[0]-tail.at(-2)[0])/60000;
  if(!(step>=1&&step<=30))return null;
  const run=[];
  for(let i=tail.length-1;i>=0;i--){
    const [ts,item]=tail[i],r=item?.reading;
    if(!finite(r?.[key])||r.period!==last.period||
      i<tail.length-1&&Math.abs((tail[i+1][0]-ts)/60000-step)>step*.15)break;
    run.unshift(r);
  }
  if(run.length<32)return null;
  const names=features[key].filter(name=>run.every(r=>finite(r[name])));
  const inputs=i=>[run[i][key]-run[i-1][key],run[i-1][key]-run[i-2][key],
    ...names.map(name=>run[i][name]-run[i-1][name])];
  const samples=[];
  for(let i=2;i<run.length-1;i++)samples.push({x:inputs(i),y:run[i+1][key]-run[i][key]});
  const errors=[],base=[],linear=[];
  for(let i=samples.length-8;i<samples.length;i++){
    const params=fit(samples.slice(0,i));
    if(!params)return null;
    const {x,y}=samples[i];
    errors.push(Math.abs(y-predictDelta(params,x)));base.push(Math.abs(y));linear.push(Math.abs(y-x[0]));
  }
  const mae=mean(errors);
  if(!(mae<Math.min(mean(base),mean(linear))))return null;
  const params=fit(samples);
  if(!params)return null;
  const input=inputs(run.length-1),change=predictDelta(params,input),estimate=last[key]+change;
  if(!finite(estimate)||estimate<limits[key][0]||estimate>limits[key][1]||
    Math.abs(change)>Math.max(...samples.map(s=>Math.abs(s.y))))return null;
  return {kind:"ridge-delta-v1",metric:key,...params,features:["delta:"+key,"previous_delta:"+key,...names.map(s=>"delta:"+s)],
    input,current:last[key],estimate,horizonMinutes:step,mae,persistenceMae:mean(base),slopeMae:mean(linear),
    trainingPairs:samples.length,validationPairs:errors.length};
}
