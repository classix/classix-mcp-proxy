// nonce.js
// Copyright (c) ClassiX Software GmbH, Hamburg (Germany)  2018-2023
// All rights reserved

// $Header: //basis_iv_tools/main/morphIT/utility/nonce.js#4 $
// $DateTime: 2023/09/26 15:08:13 $
// $Change: 233489 $
// $Author: Olszowka $

import { createHash } from 'crypto';


/** This utility modules provides a small helper function to generate nonce values in a consistent manner.
 *
 *  The default function `nonce(obj)` will generate a random SHA256 hex string, which is ensured to not exist within the passed object.
 *  If no object is passed, no existence check is performed.
 *
 * @param obj the object, in which the returned nonce should be a unique key.
 *
 * @return {string} the nonce value
 */
export function nonce(obj : Record<string, any> | Map<string, any>) {
  if (obj && obj instanceof Map) {
    return nonceMap(obj);
  }

  let id;
  do {
    id = createHash('sha256').update(Math.random()+'').digest('hex');
  } while(obj && obj[id]);
  return id;
};

/** Same as the regular nonce function, but instead of an object, operates on a map
 *
 * @param map the map to generate the nonce for
 */
export function nonceMap(map: Map<string, any>) {
  let id;
  do {
    id = createHash('sha256').update(Math.random()+'').digest('hex');
  } while(map.has(id));
  return id;
}
