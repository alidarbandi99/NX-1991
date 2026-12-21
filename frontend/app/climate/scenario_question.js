import { parseAssayInput } from "../formatting.js";

// Parse only explicitly labelled scalar inputs. Never fill gaps from another reading.
export function scenarioQuestion(query) {
  const clean=query.replace(/[۰-۹٠-٩]/g,d=>String(parseAssayInput(d))).replaceAll("٫",".").replaceAll("−","-");
  const fields={
    outside_temp_c:"دمای بیرون|دمای خارج|outside temperature",
    outside_rh_percent:"رطوبت بیرون|رطوبت خارج|outside rh",
    leaf_temp_c:"دمای برگ|leaf temperature",
    air_temp_c:"دمای هوا|دمای داخل|دما|air temperature",
    rh_percent:"رطوبت نسبی|رطوبت داخل|رطوبت|rh",
    co2_ppm:"co[₂2]|دی اکسید کربن",
    ppfd_umol_m2_s:"ppfd",
    illuminance_lux:"لوکس|lux",
  };
  const values={};
  let rest=clean;
  for(const [key,words] of Object.entries(fields)){
    const pattern=new RegExp("(?:"+words+")\\s*(?:[:=]|برابر با)?\\s*([+-]?\\d+(?:\\.\\d+)?)","gu");
    rest=rest.replace(pattern,(_,num)=>{
      if(Object.prototype.hasOwnProperty.call(values,key))values[key]=NaN;
      else values[key]=Number(num);
      return " ";
    });
  }
  if(!Object.keys(values).length)return null;
  if(!Number.isFinite(values.air_temp_c)||!Number.isFinite(values.rh_percent)
      ||!Object.values(values).every(Number.isFinite)||/\d|فارنهایت|fahrenheit|°f/.test(rest))return false;
  if(values.illuminance_lux!=null){
    if(!/خورشید|آفتاب|sunlight/.test(clean)||values.ppfd_umol_m2_s!=null)return false;
    values.indoor_light_spectrum="sunlight";
  }
  return values;
}
