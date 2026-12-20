// The second bank exists only for capacity studies.
const planned = Object.freeze(Array.from({length:24},(_,i)=>String.fromCharCode(65+i)));
export const tankChannels = Object.freeze(planned.slice(0,12));
export const rehearsalModes = Object.freeze({
  direct:Object.freeze(["direct"]), ab:Object.freeze(["A","B"]), twelve:tankChannels,
});
export const planningModes = Object.freeze({...rehearsalModes, expansion:planned});
