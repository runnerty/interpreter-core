'use strict';

const sizeof = require('object-sizeof');
const lodash = require('lodash');
const interpret = require('./lib/interpreter.js');

// Values can reference other values (FILE: "/data/@GV(ENV)/out.csv"). They are resolved again with the result of
// the previous pass until they do not change, up to this number of passes (also the maximum reference depth).
const MAX_REFERENCE_PASSES = 5;
const REFERENCE = /@(gv|getvalue|gvq|getvaluequoted|gvescape|getvalueescape|gvunescape|getvalueunescape)\s*\(/i;

function hasReference(value) {
  if (typeof value === 'string') return REFERENCE.test(value);
  if (value && typeof value === 'object') return REFERENCE.test(JSON.stringify(value));
  return false;
}

async function resolveParams(objParams, options, maxSize, globalValues) {
  const raw = Object.assign({}, objParams);
  delete raw.objParamsIsReplaced;
  delete raw.objParamsReplaced;

  let resolved = await interpreter(raw, {}, options, maxSize, globalValues);
  const referencing = Object.keys(raw).filter(key => hasReference(raw[key]));

  for (let pass = 1; pass < MAX_REFERENCE_PASSES && referencing.length; pass++) {
    const context = { objParamsIsReplaced: true, objParamsReplaced: resolved };
    const next = Object.assign({}, resolved);
    for (const key of referencing) {
      next[key] = await interpreter(raw[key], context, options, maxSize, globalValues);
    }
    if (lodash.isEqual(next, resolved)) break;
    resolved = next;
  }
  return resolved;
}

// Recursive Object Interpreter.
// An error in an expression rejects the promise (it used to be left pending for ever).
async function interpreter(inputObject, objParams = {}, options, maxSize, globalValues) {
  let params;
  if (maxSize && sizeof(inputObject) > maxSize) {
    return inputObject;
  }

  if (objParams && Object.keys(objParams).length !== 0) {
    if (!objParams.objParamsIsReplaced) {
      objParams.objParamsReplaced = await resolveParams(objParams, options, maxSize, globalValues);
      objParams.objParamsIsReplaced = true;
      params = objParams.objParamsReplaced;
    } else {
      params = objParams.objParamsReplaced;
    }
  }

  if (globalValues && (!options || !options.ignoreGlobalValues)) {
    params = addGlobalValuesToObjParams(params, globalValues);
  }

  if (typeof inputObject === 'string') {
    return interpretSecure(objParams, inputObject, params, options);
  }

  if (inputObject instanceof Array) {
    return Promise.all(inputObject.map(item => interpreter(item, objParams, options, maxSize, globalValues)));
  }

  if (inputObject instanceof Object) {
    const resObject = {};
    for (const key of Object.keys(inputObject)) {
      const _value = await interpreter(inputObject[key], objParams, options, maxSize, globalValues);
      const _key = interpretSecure(objParams, key, params, options);
      resObject[_key] = _value;
    }
    return resObject;
  }

  return inputObject;
}

function addGlobalValuesToObjParams(objParams, globalValues) {
  const rw_options = {
    ignoreGlobalValues: true
  };
  const gvs = globalValues;
  const res = {};

  for (const gv of gvs) {
    const keymaster = Object.keys(gv)[0];
    const valueObjects = gv[keymaster];
    const keysValueObjects = Object.keys(valueObjects);

    for (const valueKey of keysValueObjects) {
      const intialValue = gv[keymaster][valueKey];

      if (intialValue instanceof Object) {
        if (intialValue.format === 'text') {
          if (intialValue.value instanceof Array) {
            let i = intialValue.value.length;
            let finalValue = '';

            for (const initValue of intialValue.value) {
              i--;
              const rtext = initValue;

              const quotechar = intialValue.quotechar || '';
              const delimiter = intialValue.delimiter || '';

              if (i !== 0) {
                finalValue = finalValue + quotechar + rtext + quotechar + delimiter;
              } else {
                finalValue = finalValue + quotechar + rtext + quotechar;
              }
            }

            res[keymaster + '_' + valueKey] = finalValue;
          } else {
            const value = intialValue.value;
            res[keymaster + '_' + valueKey] = value;
          }
        } else {
          if (intialValue.format === 'json') {
            res[keymaster + '_' + valueKey] = interpretSecure(
              objParams,
              JSON.stringify(intialValue.value),
              objParams,
              rw_options
            );
          }
        }
      } else {
        res[keymaster + '_' + valueKey] = intialValue;
      }
    }
  }
  Object.assign(res, objParams);
  return res;
}

function interpretSecure(objParams, inputObject, params, options) {
  try {
    const interpret_res = interpret(inputObject, params, options);
    return interpret_res;
  } catch (err) {
    let msg = '';
    if (objParams.CHAIN_ID) {
      msg = 'CHAIN: ' + objParams.CHAIN_ID;
    } else if ('' + objParams.PROCESS_ID) {
      msg = ' PROCESS: ' + objParams.PROCESS_ID;
    }
    throw new Error(`Interpreter:${msg} : ${err} IN: ${inputObject}`);
  }
}

module.exports = interpreter;
