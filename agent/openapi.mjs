import {guide, needsDocument, routes} from './service.mjs';

const enums = (...values) => ({type:'string', enum:values});
const string = {type:'string'};
const object = {type:'object'};
const parameters = {
  q:string, kind:enums('component','template'), mode:enums('html','json'),
  offset:{type:'integer', minimum:0, default:0}, limit:{type:'integer', minimum:1, maximum:50, default:8},
  id:{type:'string', description:'Catalog ID returned by search, e.g. html:metric'},
  full:{type:'boolean', default:false},
  format:{...enums(...Object.keys(guide.formats)), default:'html'},
  slide:{type:'integer', minimum:1, default:1, description:'SVG only, one-based'},
  width:{type:'integer', minimum:320, maximum:1440, default:840, description:'SVG only, in pixels'},
};
const summaries = {
  help:'Read short instructions and example inputs',
  search:'Find components and templates, including Visualize aliases',
  get:'Inspect one item, with large examples summarized by default',
  start:'Get a complete editable draft with sample data',
  check:'Validate a draft and return warnings',
  build:'Return a playable HTML file, editable source, inline fragment or SVG',
};
const requestBody = {
  required:true,
  description:'Send a complete Studio document. HTML blocks use [type,dataOrChildren,title?]. JSON uses [type,props] or [type,children,props?].',
  content:{
    'application/json':{
      schema:{type:'object', required:['title'], properties:{
        mode:parameters.mode, title:string, version:string, theme:enums('light','dark'), tokens:object, data:object,
        blocks:{type:'array', items:{}}, slides:{type:'array', items:object},
      }},
      examples:{report:{value:guide.examples[0]}, slide:{value:guide.examples[1]}},
    },
    'text/html':{schema:string, example:'<section id="viz-composition" data-template="composition" data-version="1"><h2>Review</h2><script type="application/json">{"blocks":[{"type":"text","id":"note","data":{"text":"Ready"}}]}</script></section>'},
  },
};

/** Expose the registered operations at the actual bound port. Studio validates all component payloads. */
export function specification(port) {
  const paths = {};
  for (const [name, keys] of Object.entries(routes)) {
    const post = needsDocument(name);
    const content = {'application/json':{schema:object}};
    if (name === 'build') {
      content['text/html'] = {schema:string};
      content['image/svg+xml'] = {schema:string};
    }
    paths[name === 'help' ? '/v1' : '/v1/' + name] = {[post ? 'post' : 'get']:{
      operationId:name, summary:summaries[name],
      parameters:keys.map(key => ({name:key, in:'query', required:key === 'id', schema:parameters[key]})),
      ...(post && {requestBody}),
      responses:{
        200:{description:'Success', content},
        default:{description:'Read the error field and correct the request.', content:{'application/json':{schema:object}}},
      },
    }};
  }
  return {openapi:'3.1.0', info:{title:'Visual Studio', version:'1.0.0'}, servers:[{url:'http://127.0.0.1:' + port}], paths};
}
