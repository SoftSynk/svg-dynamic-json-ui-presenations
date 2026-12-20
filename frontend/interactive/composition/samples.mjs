import {entryFor} from '../catalog.mjs';
import {validateComposition} from '../components.mjs';
export {samples} from './examples.mjs';

export function validate(id,data) {
  if(entryFor(id).group!=='composition')throw new Error('Choose a registered composition.');
  validateComposition(data);
}
