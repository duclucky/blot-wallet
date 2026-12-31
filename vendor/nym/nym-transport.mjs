import {createRequire as makeNodeRequire} from "node:module";const require=makeNodeRequire(import.meta.url);

// ../node_modules/fake-indexeddb/build/esm/lib/errors.js
var messages = {
  AbortError: "A request was aborted, for example through a call to IDBTransaction.abort.",
  ConstraintError: "A mutation operation in the transaction failed because a constraint was not satisfied. For example, an object such as an object store or index already exists and a request attempted to create a new one.",
  DataCloneError: "The data being stored could not be cloned by the internal structured cloning algorithm.",
  DataError: "Data provided to an operation does not meet requirements.",
  InvalidAccessError: "An invalid operation was performed on an object. For example transaction creation attempt was made, but an empty scope was provided.",
  InvalidStateError: "An operation was called on an object on which it is not allowed or at a time when it is not allowed. Also occurs if a request is made on a source object that has been deleted or removed. Use TransactionInactiveError or ReadOnlyError when possible, as they are more specific variations of InvalidStateError.",
  NotFoundError: "The operation failed because the requested database object could not be found. For example, an object store did not exist but was being opened.",
  ReadOnlyError: 'The mutating operation was attempted in a "readonly" transaction.',
  TransactionInactiveError: "A request was placed against a transaction which is currently not active, or which is finished.",
  SyntaxError: "The keypath argument contains an invalid key path",
  VersionError: "An attempt was made to open a database using a lower version than the existing version."
};
var setErrorCode = (error, value) => {
  Object.defineProperty(error, "code", {
    value,
    writable: false,
    enumerable: true,
    configurable: false
  });
};
var AbortError = class extends DOMException {
  constructor(message = messages.AbortError) {
    super(message, "AbortError");
  }
};
var ConstraintError = class extends DOMException {
  constructor(message = messages.ConstraintError) {
    super(message, "ConstraintError");
  }
};
var DataError = class extends DOMException {
  constructor(message = messages.DataError) {
    super(message, "DataError");
    setErrorCode(this, 0);
  }
};
var InvalidAccessError = class extends DOMException {
  constructor(message = messages.InvalidAccessError) {
    super(message, "InvalidAccessError");
  }
};
var InvalidStateError = class extends DOMException {
  constructor(message = messages.InvalidStateError) {
    super(message, "InvalidStateError");
    setErrorCode(this, 11);
  }
};
var NotFoundError = class extends DOMException {
  constructor(message = messages.NotFoundError) {
    super(message, "NotFoundError");
  }
};
var ReadOnlyError = class extends DOMException {
  constructor(message = messages.ReadOnlyError) {
    super(message, "ReadOnlyError");
  }
};
var SyntaxError = class extends DOMException {
  constructor(message = messages.VersionError) {
    super(message, "SyntaxError");
    setErrorCode(this, 12);
  }
};
var TransactionInactiveError = class extends DOMException {
  constructor(message = messages.TransactionInactiveError) {
    super(message, "TransactionInactiveError");
    setErrorCode(this, 0);
  }
};
var VersionError = class extends DOMException {
  constructor(message = messages.VersionError) {
    super(message, "VersionError");
  }
};

// ../node_modules/fake-indexeddb/build/esm/lib/isSharedArrayBuffer.js
function isSharedArrayBuffer(input) {
  return typeof SharedArrayBuffer !== "undefined" && input instanceof SharedArrayBuffer;
}

// ../node_modules/fake-indexeddb/build/esm/lib/valueToKeyWithoutThrowing.js
var INVALID_TYPE = Symbol("INVALID_TYPE");
var INVALID_VALUE = Symbol("INVALID_VALUE");
var valueToKeyWithoutThrowing = (input, seen) => {
  if (typeof input === "number") {
    if (isNaN(input)) {
      return INVALID_VALUE;
    }
    return input;
  } else if (Object.prototype.toString.call(input) === "[object Date]") {
    const ms = input.valueOf();
    if (isNaN(ms)) {
      return INVALID_VALUE;
    }
    return new Date(ms);
  } else if (typeof input === "string") {
    return input;
  } else if (
    // https://w3c.github.io/IndexedDB/#ref-for-dfn-buffer-source-type
    input instanceof ArrayBuffer || isSharedArrayBuffer(input) || typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView && ArrayBuffer.isView(input)
  ) {
    if ("detached" in input ? input.detached : input.byteLength === 0) {
      return INVALID_VALUE;
    }
    let arrayBuffer;
    let offset = 0;
    let length = 0;
    if (input instanceof ArrayBuffer || isSharedArrayBuffer(input)) {
      arrayBuffer = input;
      length = input.byteLength;
    } else {
      arrayBuffer = input.buffer;
      offset = input.byteOffset;
      length = input.byteLength;
    }
    return arrayBuffer.slice(offset, offset + length);
  } else if (Array.isArray(input)) {
    if (seen === void 0) {
      seen = /* @__PURE__ */ new Set();
    } else if (seen.has(input)) {
      return INVALID_VALUE;
    }
    seen.add(input);
    let hasInvalid = false;
    const keys = Array.from({
      length: input.length
    }, (_, i) => {
      if (hasInvalid) {
        return;
      }
      const hop = Object.hasOwn(input, i);
      if (!hop) {
        hasInvalid = true;
        return;
      }
      const entry = input[i];
      const key = valueToKeyWithoutThrowing(entry, seen);
      if (key === INVALID_VALUE || key === INVALID_TYPE) {
        hasInvalid = true;
        return;
      }
      return key;
    });
    if (hasInvalid) {
      return INVALID_VALUE;
    }
    return keys;
  } else {
    return INVALID_TYPE;
  }
};
var valueToKeyWithoutThrowing_default = valueToKeyWithoutThrowing;

// ../node_modules/fake-indexeddb/build/esm/lib/valueToKey.js
var valueToKey = (input, seen) => {
  const result = valueToKeyWithoutThrowing_default(input, seen);
  if (result === INVALID_VALUE || result === INVALID_TYPE) {
    throw new DataError();
  }
  return result;
};
var valueToKey_default = valueToKey;

// ../node_modules/fake-indexeddb/build/esm/lib/cmp.js
var getType = (x) => {
  if (typeof x === "number") {
    return "Number";
  }
  if (Object.prototype.toString.call(x) === "[object Date]") {
    return "Date";
  }
  if (Array.isArray(x)) {
    return "Array";
  }
  if (typeof x === "string") {
    return "String";
  }
  if (x instanceof ArrayBuffer) {
    return "Binary";
  }
  throw new DataError();
};
var cmpKeys = (first, second) => {
  const t1 = getType(first);
  const t2 = getType(second);
  if (t1 !== t2) {
    if (t1 === "Array") {
      return 1;
    }
    if (t1 === "Binary" && (t2 === "String" || t2 === "Date" || t2 === "Number")) {
      return 1;
    }
    if (t1 === "String" && (t2 === "Date" || t2 === "Number")) {
      return 1;
    }
    if (t1 === "Date" && t2 === "Number") {
      return 1;
    }
    return -1;
  }
  if (t1 === "Binary") {
    const firstBytes = new Uint8Array(first);
    const secondBytes = new Uint8Array(second);
    const firstLen = firstBytes.length;
    const secondLen = secondBytes.length;
    const length = Math.min(firstLen, secondLen);
    for (let i = 0; i < length; i++) {
      if (firstBytes[i] > secondBytes[i]) {
        return 1;
      }
      if (firstBytes[i] < secondBytes[i]) {
        return -1;
      }
    }
    if (firstLen > secondLen) {
      return 1;
    }
    if (firstLen < secondLen) {
      return -1;
    }
    return 0;
  }
  if (t1 === "Array") {
    const length = Math.min(first.length, second.length);
    for (let i = 0; i < length; i++) {
      const result = cmpKeys(first[i], second[i]);
      if (result !== 0) {
        return result;
      }
    }
    if (first.length > second.length) {
      return 1;
    }
    if (first.length < second.length) {
      return -1;
    }
    return 0;
  }
  if (t1 === "Date") {
    if (first.getTime() === second.getTime()) {
      return 0;
    }
  } else {
    if (first === second) {
      return 0;
    }
  }
  return first > second ? 1 : -1;
};
var cmp = (first, second) => {
  if (second === void 0) {
    throw new TypeError();
  }
  return cmpKeys(valueToKey_default(first), valueToKey_default(second));
};
var cmp_default = cmp;

// ../node_modules/fake-indexeddb/build/esm/FDBKeyRange.js
var FDBKeyRange = class _FDBKeyRange {
  static only(value) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    value = valueToKey_default(value);
    return new _FDBKeyRange(value, value, false, false);
  }
  static lowerBound(lower, open = false) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    lower = valueToKey_default(lower);
    return new _FDBKeyRange(lower, void 0, open, true);
  }
  static upperBound(upper, open = false) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    upper = valueToKey_default(upper);
    return new _FDBKeyRange(void 0, upper, true, open);
  }
  static bound(lower, upper, lowerOpen = false, upperOpen = false) {
    if (arguments.length < 2) {
      throw new TypeError();
    }
    lower = valueToKey_default(lower);
    upper = valueToKey_default(upper);
    const cmpResult = cmpKeys(lower, upper);
    if (cmpResult === 1 || cmpResult === 0 && (lowerOpen || upperOpen)) {
      throw new DataError();
    }
    return new _FDBKeyRange(lower, upper, lowerOpen, upperOpen);
  }
  constructor(lower, upper, lowerOpen, upperOpen) {
    this.lower = lower;
    this.upper = upper;
    this.lowerOpen = lowerOpen;
    this.upperOpen = upperOpen;
  }
  // https://w3c.github.io/IndexedDB/#dom-idbkeyrange-includes
  includes(key) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    key = valueToKey_default(key);
    if (this.lower !== void 0) {
      const cmpResult = cmpKeys(this.lower, key);
      if (cmpResult === 1 || cmpResult === 0 && this.lowerOpen) {
        return false;
      }
    }
    if (this.upper !== void 0) {
      const cmpResult = cmpKeys(this.upper, key);
      if (cmpResult === -1 || cmpResult === 0 && this.upperOpen) {
        return false;
      }
    }
    return true;
  }
  get [Symbol.toStringTag]() {
    return "IDBKeyRange";
  }
};
var FDBKeyRange_default = FDBKeyRange;

// ../node_modules/fake-indexeddb/build/esm/lib/extractKey.js
var extractKey = (keyPath, value) => {
  if (Array.isArray(keyPath)) {
    const result = [];
    for (let item of keyPath) {
      if (item !== void 0 && item !== null && typeof item !== "string" && item.toString) {
        item = item.toString();
      }
      const key = extractKey(item, value).key;
      result.push(valueToKey_default(key));
    }
    return {
      type: "found",
      key: result
    };
  }
  if (keyPath === "") {
    return {
      type: "found",
      key: value
    };
  }
  let remainingKeyPath = keyPath;
  let object = value;
  while (remainingKeyPath !== null) {
    let identifier;
    const i = remainingKeyPath.indexOf(".");
    if (i >= 0) {
      identifier = remainingKeyPath.slice(0, i);
      remainingKeyPath = remainingKeyPath.slice(i + 1);
    } else {
      identifier = remainingKeyPath;
      remainingKeyPath = null;
    }
    const isSpecialIdentifier = identifier === "length" && (typeof object === "string" || Array.isArray(object)) || (identifier === "size" || identifier === "type") && typeof Blob !== "undefined" && object instanceof Blob || (identifier === "name" || identifier === "lastModified") && typeof File !== "undefined" && object instanceof File;
    if (!isSpecialIdentifier && (typeof object !== "object" || object === null || !Object.hasOwn(object, identifier))) {
      return {
        type: "notFound"
      };
    }
    object = object[identifier];
  }
  return {
    type: "found",
    key: object
  };
};
var extractKey_default = extractKey;

// ../node_modules/fake-indexeddb/build/esm/lib/cloneValueForInsertion.js
function cloneValueForInsertion(value, transaction) {
  if (transaction._state !== "active") {
    throw new Error("Assert: transaction state is active");
  }
  transaction._state = "inactive";
  try {
    return structuredClone(value);
  } finally {
    transaction._state = "active";
  }
}

// ../node_modules/fake-indexeddb/build/esm/FDBCursor.js
var getEffectiveObjectStore = (cursor) => {
  if (cursor.source instanceof FDBObjectStore_default) {
    return cursor.source;
  }
  return cursor.source.objectStore;
};
var makeKeyRange = (range, lowers, uppers) => {
  let lower = range !== void 0 ? range.lower : void 0;
  let upper = range !== void 0 ? range.upper : void 0;
  for (const lowerTemp of lowers) {
    if (lowerTemp === void 0) {
      continue;
    }
    if (lower === void 0 || cmpKeys(lower, lowerTemp) === 1) {
      lower = lowerTemp;
    }
  }
  for (const upperTemp of uppers) {
    if (upperTemp === void 0) {
      continue;
    }
    if (upper === void 0 || cmpKeys(upper, upperTemp) === -1) {
      upper = upperTemp;
    }
  }
  if (lower !== void 0 && upper !== void 0) {
    return FDBKeyRange_default.bound(lower, upper);
  }
  if (lower !== void 0) {
    return FDBKeyRange_default.lowerBound(lower);
  }
  if (upper !== void 0) {
    return FDBKeyRange_default.upperBound(upper);
  }
};
var FDBCursor = class {
  _gotValue = false;
  _position = void 0;
  // Key of previously returned record
  _objectStorePosition = void 0;
  _keyOnly = false;
  _key = void 0;
  _primaryKey = void 0;
  constructor(source, range, direction = "next", request, keyOnly = false) {
    this._range = range;
    this._source = source;
    this._direction = direction;
    this._request = request;
    this._keyOnly = keyOnly;
  }
  // Read only properties
  get source() {
    return this._source;
  }
  set source(val) {
  }
  get request() {
    return this._request;
  }
  set request(val) {
  }
  get direction() {
    return this._direction;
  }
  set direction(val) {
  }
  get key() {
    return this._key;
  }
  set key(val) {
  }
  get primaryKey() {
    return this._primaryKey;
  }
  set primaryKey(val) {
  }
  // https://w3c.github.io/IndexedDB/#iterate-a-cursor
  _iterate(key, primaryKey) {
    const sourceIsObjectStore = this.source instanceof FDBObjectStore_default;
    const records = this.source instanceof FDBObjectStore_default ? this.source._rawObjectStore.records : this.source._rawIndex.records;
    let foundRecord;
    if (this.direction === "next") {
      const range = makeKeyRange(this._range, [key, this._position], []);
      for (const record of records.values(range)) {
        const cmpResultKey = key !== void 0 ? cmpKeys(record.key, key) : void 0;
        const cmpResultPosition = this._position !== void 0 ? cmpKeys(record.key, this._position) : void 0;
        if (key !== void 0) {
          if (cmpResultKey === -1) {
            continue;
          }
        }
        if (primaryKey !== void 0) {
          if (cmpResultKey === -1) {
            continue;
          }
          const cmpResultPrimaryKey = cmpKeys(record.value, primaryKey);
          if (cmpResultKey === 0 && cmpResultPrimaryKey === -1) {
            continue;
          }
        }
        if (this._position !== void 0 && sourceIsObjectStore) {
          if (cmpResultPosition !== 1) {
            continue;
          }
        }
        if (this._position !== void 0 && !sourceIsObjectStore) {
          if (cmpResultPosition === -1) {
            continue;
          }
          if (cmpResultPosition === 0 && cmpKeys(record.value, this._objectStorePosition) !== 1) {
            continue;
          }
        }
        if (this._range !== void 0) {
          if (!this._range.includes(record.key)) {
            continue;
          }
        }
        foundRecord = record;
        break;
      }
    } else if (this.direction === "nextunique") {
      const range = makeKeyRange(this._range, [key, this._position], []);
      for (const record of records.values(range)) {
        if (key !== void 0) {
          if (cmpKeys(record.key, key) === -1) {
            continue;
          }
        }
        if (this._position !== void 0) {
          if (cmpKeys(record.key, this._position) !== 1) {
            continue;
          }
        }
        if (this._range !== void 0) {
          if (!this._range.includes(record.key)) {
            continue;
          }
        }
        foundRecord = record;
        break;
      }
    } else if (this.direction === "prev") {
      const range = makeKeyRange(this._range, [], [key, this._position]);
      for (const record of records.values(range, "prev")) {
        const cmpResultKey = key !== void 0 ? cmpKeys(record.key, key) : void 0;
        const cmpResultPosition = this._position !== void 0 ? cmpKeys(record.key, this._position) : void 0;
        if (key !== void 0) {
          if (cmpResultKey === 1) {
            continue;
          }
        }
        if (primaryKey !== void 0) {
          if (cmpResultKey === 1) {
            continue;
          }
          const cmpResultPrimaryKey = cmpKeys(record.value, primaryKey);
          if (cmpResultKey === 0 && cmpResultPrimaryKey === 1) {
            continue;
          }
        }
        if (this._position !== void 0 && sourceIsObjectStore) {
          if (cmpResultPosition !== -1) {
            continue;
          }
        }
        if (this._position !== void 0 && !sourceIsObjectStore) {
          if (cmpResultPosition === 1) {
            continue;
          }
          if (cmpResultPosition === 0 && cmpKeys(record.value, this._objectStorePosition) !== -1) {
            continue;
          }
        }
        if (this._range !== void 0) {
          if (!this._range.includes(record.key)) {
            continue;
          }
        }
        foundRecord = record;
        break;
      }
    } else if (this.direction === "prevunique") {
      let tempRecord;
      const range = makeKeyRange(this._range, [], [key, this._position]);
      for (const record of records.values(range, "prev")) {
        if (key !== void 0) {
          if (cmpKeys(record.key, key) === 1) {
            continue;
          }
        }
        if (this._position !== void 0) {
          if (cmpKeys(record.key, this._position) !== -1) {
            continue;
          }
        }
        if (this._range !== void 0) {
          if (!this._range.includes(record.key)) {
            continue;
          }
        }
        tempRecord = record;
        break;
      }
      if (tempRecord) {
        foundRecord = records.get(tempRecord.key);
      }
    }
    let result;
    if (!foundRecord) {
      this._key = void 0;
      if (!sourceIsObjectStore) {
        this._objectStorePosition = void 0;
      }
      if (!this._keyOnly && this.toString() === "[object IDBCursorWithValue]") {
        this.value = void 0;
      }
      result = null;
    } else {
      this._position = foundRecord.key;
      if (!sourceIsObjectStore) {
        this._objectStorePosition = foundRecord.value;
      }
      this._key = foundRecord.key;
      if (sourceIsObjectStore) {
        this._primaryKey = structuredClone(foundRecord.key);
        if (!this._keyOnly && this.toString() === "[object IDBCursorWithValue]") {
          this.value = structuredClone(foundRecord.value);
        }
      } else {
        this._primaryKey = structuredClone(foundRecord.value);
        if (!this._keyOnly && this.toString() === "[object IDBCursorWithValue]") {
          if (this.source instanceof FDBObjectStore_default) {
            throw new Error("This should never happen");
          }
          const value = this.source.objectStore._rawObjectStore.getValue(foundRecord.value);
          this.value = structuredClone(value);
        }
      }
      this._gotValue = true;
      result = this;
    }
    return result;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBCursor-update-IDBRequest-any-value
  update(value) {
    if (value === void 0) {
      throw new TypeError();
    }
    const effectiveObjectStore = getEffectiveObjectStore(this);
    const effectiveKey = Object.hasOwn(this.source, "_rawIndex") ? this.primaryKey : this._position;
    const transaction = effectiveObjectStore.transaction;
    if (transaction._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (transaction.mode === "readonly") {
      throw new ReadOnlyError();
    }
    if (effectiveObjectStore._rawObjectStore.deleted) {
      throw new InvalidStateError();
    }
    if (!(this.source instanceof FDBObjectStore_default) && this.source._rawIndex.deleted) {
      throw new InvalidStateError();
    }
    if (!this._gotValue || !Object.hasOwn(this, "value")) {
      throw new InvalidStateError();
    }
    const clone = cloneValueForInsertion(value, transaction);
    if (effectiveObjectStore.keyPath !== null) {
      let tempKey;
      try {
        tempKey = extractKey_default(effectiveObjectStore.keyPath, clone).key;
      } catch (err) {
      }
      if (cmp_default(tempKey, effectiveKey) !== 0) {
        throw new DataError();
      }
    }
    const record = {
      key: effectiveKey,
      value: clone
    };
    return transaction._execRequestAsync({
      operation: effectiveObjectStore._rawObjectStore.storeRecord.bind(effectiveObjectStore._rawObjectStore, record, false, transaction._rollbackLog),
      source: this
    });
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBCursor-advance-void-unsigned-long-count
  advance(count) {
    if (!Number.isInteger(count) || count <= 0) {
      throw new TypeError();
    }
    const effectiveObjectStore = getEffectiveObjectStore(this);
    const transaction = effectiveObjectStore.transaction;
    if (transaction._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (effectiveObjectStore._rawObjectStore.deleted) {
      throw new InvalidStateError();
    }
    if (!(this.source instanceof FDBObjectStore_default) && this.source._rawIndex.deleted) {
      throw new InvalidStateError();
    }
    if (!this._gotValue) {
      throw new InvalidStateError();
    }
    if (this._request) {
      this._request.readyState = "pending";
    }
    transaction._execRequestAsync({
      operation: () => {
        let result;
        for (let i = 0; i < count; i++) {
          result = this._iterate();
          if (!result) {
            break;
          }
        }
        return result;
      },
      request: this._request,
      source: this.source
    });
    this._gotValue = false;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBCursor-continue-void-any-key
  continue(key) {
    const effectiveObjectStore = getEffectiveObjectStore(this);
    const transaction = effectiveObjectStore.transaction;
    if (transaction._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (effectiveObjectStore._rawObjectStore.deleted) {
      throw new InvalidStateError();
    }
    if (!(this.source instanceof FDBObjectStore_default) && this.source._rawIndex.deleted) {
      throw new InvalidStateError();
    }
    if (!this._gotValue) {
      throw new InvalidStateError();
    }
    if (key !== void 0) {
      key = valueToKey_default(key);
      const cmpResult = cmpKeys(key, this._position);
      if (cmpResult <= 0 && (this.direction === "next" || this.direction === "nextunique") || cmpResult >= 0 && (this.direction === "prev" || this.direction === "prevunique")) {
        throw new DataError();
      }
    }
    if (this._request) {
      this._request.readyState = "pending";
    }
    transaction._execRequestAsync({
      operation: this._iterate.bind(this, key),
      request: this._request,
      source: this.source
    });
    this._gotValue = false;
  }
  // hthttps://w3c.github.io/IndexedDB/#dom-idbcursor-continueprimarykey
  continuePrimaryKey(key, primaryKey) {
    const effectiveObjectStore = getEffectiveObjectStore(this);
    const transaction = effectiveObjectStore.transaction;
    if (transaction._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (effectiveObjectStore._rawObjectStore.deleted) {
      throw new InvalidStateError();
    }
    if (!(this.source instanceof FDBObjectStore_default) && this.source._rawIndex.deleted) {
      throw new InvalidStateError();
    }
    if (this.source instanceof FDBObjectStore_default || this.direction !== "next" && this.direction !== "prev") {
      throw new InvalidAccessError();
    }
    if (!this._gotValue) {
      throw new InvalidStateError();
    }
    if (key === void 0 || primaryKey === void 0) {
      throw new DataError();
    }
    key = valueToKey_default(key);
    const cmpResult = cmpKeys(key, this._position);
    if (cmpResult === -1 && this.direction === "next" || cmpResult === 1 && this.direction === "prev") {
      throw new DataError();
    }
    primaryKey = valueToKey_default(primaryKey);
    const cmpResult2 = cmpKeys(primaryKey, this._objectStorePosition);
    if (cmpResult === 0) {
      if (cmpResult2 <= 0 && this.direction === "next" || cmpResult2 >= 0 && this.direction === "prev") {
        throw new DataError();
      }
    }
    if (this._request) {
      this._request.readyState = "pending";
    }
    transaction._execRequestAsync({
      operation: this._iterate.bind(this, key, primaryKey),
      request: this._request,
      source: this.source
    });
    this._gotValue = false;
  }
  delete() {
    const effectiveObjectStore = getEffectiveObjectStore(this);
    const effectiveKey = Object.hasOwn(this.source, "_rawIndex") ? this.primaryKey : this._position;
    const transaction = effectiveObjectStore.transaction;
    if (transaction._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (transaction.mode === "readonly") {
      throw new ReadOnlyError();
    }
    if (effectiveObjectStore._rawObjectStore.deleted) {
      throw new InvalidStateError();
    }
    if (!(this.source instanceof FDBObjectStore_default) && this.source._rawIndex.deleted) {
      throw new InvalidStateError();
    }
    if (!this._gotValue || !Object.hasOwn(this, "value")) {
      throw new InvalidStateError();
    }
    return transaction._execRequestAsync({
      operation: effectiveObjectStore._rawObjectStore.deleteRecord.bind(effectiveObjectStore._rawObjectStore, effectiveKey, transaction._rollbackLog),
      source: this
    });
  }
  get [Symbol.toStringTag]() {
    return "IDBCursor";
  }
};
var FDBCursor_default = FDBCursor;

// ../node_modules/fake-indexeddb/build/esm/FDBCursorWithValue.js
var FDBCursorWithValue = class extends FDBCursor_default {
  value = void 0;
  constructor(source, range, direction, request) {
    super(source, range, direction, request);
  }
  get [Symbol.toStringTag]() {
    return "IDBCursorWithValue";
  }
};
var FDBCursorWithValue_default = FDBCursorWithValue;

// ../node_modules/fake-indexeddb/build/esm/lib/FakeEventTarget.js
var stopped = (event, listener) => {
  return event.immediatePropagationStopped || event.eventPhase === event.CAPTURING_PHASE && listener.capture === false || event.eventPhase === event.BUBBLING_PHASE && listener.capture === true;
};
var invokeEventListeners = (event, obj) => {
  event.currentTarget = obj;
  const errors = [];
  const invoke = (callbackOrObject) => {
    try {
      const callback2 = typeof callbackOrObject === "function" ? callbackOrObject : callbackOrObject.handleEvent;
      callback2.call(event.currentTarget, event);
    } catch (err) {
      errors.push(err);
    }
  };
  for (const listener of obj.listeners.slice()) {
    if (event.type !== listener.type || stopped(event, listener)) {
      continue;
    }
    invoke(listener.callback);
  }
  const typeToProp = {
    abort: "onabort",
    blocked: "onblocked",
    close: "onclose",
    complete: "oncomplete",
    error: "onerror",
    success: "onsuccess",
    upgradeneeded: "onupgradeneeded",
    versionchange: "onversionchange"
  };
  const prop = typeToProp[event.type];
  if (prop === void 0) {
    throw new Error(`Unknown event type: "${event.type}"`);
  }
  const callback = event.currentTarget[prop];
  if (callback) {
    const listener = {
      callback,
      capture: false,
      type: event.type
    };
    if (!stopped(event, listener)) {
      invoke(listener.callback);
    }
  }
  if (errors.length) {
    throw new AggregateError(errors);
  }
};
var FakeEventTarget = class {
  listeners = [];
  // These will be overridden in individual subclasses and made not readonly
  addEventListener(type, callback, options) {
    const capture = !!(typeof options === "object" && options ? options.capture : options);
    this.listeners.push({
      callback,
      capture,
      type
    });
  }
  removeEventListener(type, callback, options) {
    const capture = !!(typeof options === "object" && options ? options.capture : options);
    const i = this.listeners.findIndex((listener) => {
      return listener.type === type && listener.callback === callback && listener.capture === capture;
    });
    this.listeners.splice(i, 1);
  }
  // http://www.w3.org/TR/dom/#dispatching-events
  dispatchEvent(event) {
    if (event.dispatched || !event.initialized) {
      throw new InvalidStateError("The object is in an invalid state.");
    }
    event.isTrusted = false;
    event.dispatched = true;
    event.target = this;
    event.eventPhase = event.CAPTURING_PHASE;
    for (const obj of event.eventPath) {
      if (!event.propagationStopped) {
        invokeEventListeners(event, obj);
      }
    }
    event.eventPhase = event.AT_TARGET;
    if (!event.propagationStopped) {
      invokeEventListeners(event, event.target);
    }
    if (event.bubbles) {
      event.eventPath.reverse();
      event.eventPhase = event.BUBBLING_PHASE;
      for (const obj of event.eventPath) {
        if (!event.propagationStopped) {
          invokeEventListeners(event, obj);
        }
      }
    }
    event.dispatched = false;
    event.eventPhase = event.NONE;
    event.currentTarget = null;
    if (event.canceled) {
      return false;
    }
    return true;
  }
};
var FakeEventTarget_default = FakeEventTarget;

// ../node_modules/fake-indexeddb/build/esm/FDBRequest.js
var FDBRequest = class extends FakeEventTarget_default {
  _result = null;
  _error = null;
  source = null;
  transaction = null;
  readyState = "pending";
  onsuccess = null;
  onerror = null;
  get error() {
    if (this.readyState === "pending") {
      throw new InvalidStateError();
    }
    return this._error;
  }
  set error(value) {
    this._error = value;
  }
  get result() {
    if (this.readyState === "pending") {
      throw new InvalidStateError();
    }
    return this._result;
  }
  set result(value) {
    this._result = value;
  }
  get [Symbol.toStringTag]() {
    return "IDBRequest";
  }
};
var FDBRequest_default = FDBRequest;

// ../node_modules/fake-indexeddb/build/esm/lib/FakeDOMStringList.js
var FakeDOMStringList = class {
  constructor(...values) {
    this._values = values;
    for (let i = 0; i < values.length; i++) {
      this[i] = values[i];
    }
  }
  contains(value) {
    return this._values.includes(value);
  }
  item(i) {
    if (i < 0 || i >= this._values.length) {
      return null;
    }
    return this._values[i];
  }
  get length() {
    return this._values.length;
  }
  [Symbol.iterator]() {
    return this._values[Symbol.iterator]();
  }
  // Handled by proxy
  // Used internally, should not be used by others. I could maybe get rid of these and replace rather than mutate, but too lazy to check the spec.
  _push(...values) {
    for (let i = 0; i < values.length; i++) {
      this[this._values.length + i] = values[i];
    }
    this._values.push(...values);
  }
  _sort(...values) {
    this._values.sort(...values);
    for (let i = 0; i < this._values.length; i++) {
      this[i] = this._values[i];
    }
    return this;
  }
};
var FakeDOMStringList_default = FakeDOMStringList;

// ../node_modules/fake-indexeddb/build/esm/lib/valueToKeyRange.js
var valueToKeyRange = (value, nullDisallowedFlag = false) => {
  if (value instanceof FDBKeyRange_default) {
    return value;
  }
  if (value === null || value === void 0) {
    if (nullDisallowedFlag) {
      throw new DataError();
    }
    return new FDBKeyRange_default(void 0, void 0, false, false);
  }
  const key = valueToKey_default(value);
  return FDBKeyRange_default.only(key);
};
var valueToKeyRange_default = valueToKeyRange;

// ../node_modules/fake-indexeddb/build/esm/lib/getKeyPath.js
var convertKey = (key) => typeof key === "object" && key ? key + "" : key;
function getKeyPath(keyPath) {
  return Array.isArray(keyPath) ? keyPath.map(convertKey) : convertKey(keyPath);
}

// ../node_modules/fake-indexeddb/build/esm/lib/isPotentiallyValidKeyRange.js
var isPotentiallyValidKeyRange = (value) => {
  if (value instanceof FDBKeyRange_default) {
    return true;
  }
  const key = valueToKeyWithoutThrowing_default(value);
  return key !== INVALID_TYPE;
};
var isPotentiallyValidKeyRange_default = isPotentiallyValidKeyRange;

// ../node_modules/fake-indexeddb/build/esm/lib/enforceRange.js
var enforceRange = (num, type) => {
  const min = 0;
  const max = type === "unsigned long" ? 4294967295 : 9007199254740991;
  if (isNaN(num) || num < min || num > max) {
    throw new TypeError();
  }
  if (num >= 0) {
    return Math.floor(num);
  }
};
var enforceRange_default = enforceRange;

// ../node_modules/fake-indexeddb/build/esm/lib/extractGetAllOptions.js
var extractGetAllOptions = (queryOrOptions, count, numArguments) => {
  let query;
  let direction;
  if (queryOrOptions === void 0 || queryOrOptions === null || isPotentiallyValidKeyRange_default(queryOrOptions)) {
    query = queryOrOptions;
    if (numArguments > 1 && count !== void 0) {
      count = enforceRange_default(count, "unsigned long");
    }
  } else {
    const getAllOptions = queryOrOptions;
    if (getAllOptions.query !== void 0) {
      query = getAllOptions.query;
    }
    if (getAllOptions.count !== void 0) {
      count = enforceRange_default(getAllOptions.count, "unsigned long");
    }
    if (getAllOptions.direction !== void 0) {
      direction = getAllOptions.direction;
    }
  }
  return {
    query,
    count,
    direction
  };
};
var extractGetAllOptions_default = extractGetAllOptions;

// ../node_modules/fake-indexeddb/build/esm/FDBIndex.js
var confirmActiveTransaction = (index) => {
  if (index._rawIndex.deleted || index.objectStore._rawObjectStore.deleted) {
    throw new InvalidStateError();
  }
  if (index.objectStore.transaction._state !== "active") {
    throw new TransactionInactiveError();
  }
};
var FDBIndex = class {
  constructor(objectStore, rawIndex) {
    this._rawIndex = rawIndex;
    this._name = rawIndex.name;
    this.objectStore = objectStore;
    this.keyPath = getKeyPath(rawIndex.keyPath);
    this.multiEntry = rawIndex.multiEntry;
    this.unique = rawIndex.unique;
  }
  get name() {
    return this._name;
  }
  // https://w3c.github.io/IndexedDB/#dom-idbindex-name
  set name(name) {
    const transaction = this.objectStore.transaction;
    if (!transaction.db._runningVersionchangeTransaction) {
      throw transaction._state === "active" ? new InvalidStateError() : new TransactionInactiveError();
    }
    if (transaction._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (this._rawIndex.deleted || this.objectStore._rawObjectStore.deleted) {
      throw new InvalidStateError();
    }
    name = String(name);
    if (name === this._name) {
      return;
    }
    if (this.objectStore.indexNames.contains(name)) {
      throw new ConstraintError();
    }
    const oldName = this._name;
    const oldIndexNames = [...this.objectStore.indexNames];
    this._name = name;
    this._rawIndex.name = name;
    this.objectStore._indexesCache.delete(oldName);
    this.objectStore._indexesCache.set(name, this);
    this.objectStore._rawObjectStore.rawIndexes.delete(oldName);
    this.objectStore._rawObjectStore.rawIndexes.set(name, this._rawIndex);
    this.objectStore.indexNames = new FakeDOMStringList_default(...Array.from(this.objectStore._rawObjectStore.rawIndexes.keys()).filter((indexName) => {
      const index = this.objectStore._rawObjectStore.rawIndexes.get(indexName);
      return index && !index.deleted;
    }).sort());
    if (!this.objectStore.transaction._createdIndexes.has(this._rawIndex)) {
      transaction._rollbackLog.push(() => {
        this._name = oldName;
        this._rawIndex.name = oldName;
        this.objectStore._indexesCache.delete(name);
        this.objectStore._indexesCache.set(oldName, this);
        this.objectStore._rawObjectStore.rawIndexes.delete(name);
        this.objectStore._rawObjectStore.rawIndexes.set(oldName, this._rawIndex);
        this.objectStore.indexNames = new FakeDOMStringList_default(...oldIndexNames);
      });
    }
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBIndex-openCursor-IDBRequest-any-range-IDBCursorDirection-direction
  openCursor(range, direction) {
    confirmActiveTransaction(this);
    if (range === null) {
      range = void 0;
    }
    if (range !== void 0 && !(range instanceof FDBKeyRange_default)) {
      range = FDBKeyRange_default.only(valueToKey_default(range));
    }
    const request = new FDBRequest_default();
    request.source = this;
    request.transaction = this.objectStore.transaction;
    const cursor = new FDBCursorWithValue_default(this, range, direction, request);
    return this.objectStore.transaction._execRequestAsync({
      operation: cursor._iterate.bind(cursor),
      request,
      source: this
    });
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBIndex-openKeyCursor-IDBRequest-any-range-IDBCursorDirection-direction
  openKeyCursor(range, direction) {
    confirmActiveTransaction(this);
    if (range === null) {
      range = void 0;
    }
    if (range !== void 0 && !(range instanceof FDBKeyRange_default)) {
      range = FDBKeyRange_default.only(valueToKey_default(range));
    }
    const request = new FDBRequest_default();
    request.source = this;
    request.transaction = this.objectStore.transaction;
    const cursor = new FDBCursor_default(this, range, direction, request, true);
    return this.objectStore.transaction._execRequestAsync({
      operation: cursor._iterate.bind(cursor),
      request,
      source: this
    });
  }
  get(key) {
    confirmActiveTransaction(this);
    if (!(key instanceof FDBKeyRange_default)) {
      key = valueToKey_default(key);
    }
    return this.objectStore.transaction._execRequestAsync({
      operation: this._rawIndex.getValue.bind(this._rawIndex, key),
      source: this
    });
  }
  // http://w3c.github.io/IndexedDB/#dom-idbindex-getall
  getAll(queryOrOptions, count) {
    const options = extractGetAllOptions_default(queryOrOptions, count, arguments.length);
    confirmActiveTransaction(this);
    const range = valueToKeyRange_default(options.query);
    return this.objectStore.transaction._execRequestAsync({
      operation: this._rawIndex.getAllValues.bind(this._rawIndex, range, options.count, options.direction),
      source: this
    });
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBIndex-getKey-IDBRequest-any-key
  getKey(key) {
    confirmActiveTransaction(this);
    if (!(key instanceof FDBKeyRange_default)) {
      key = valueToKey_default(key);
    }
    return this.objectStore.transaction._execRequestAsync({
      operation: this._rawIndex.getKey.bind(this._rawIndex, key),
      source: this
    });
  }
  // http://w3c.github.io/IndexedDB/#dom-idbindex-getallkeys
  getAllKeys(queryOrOptions, count) {
    const options = extractGetAllOptions_default(queryOrOptions, count, arguments.length);
    confirmActiveTransaction(this);
    const range = valueToKeyRange_default(options.query);
    return this.objectStore.transaction._execRequestAsync({
      operation: this._rawIndex.getAllKeys.bind(this._rawIndex, range, options.count, options.direction),
      source: this
    });
  }
  // https://www.w3.org/TR/IndexedDB/#dom-idbobjectstore-getallrecords
  getAllRecords(options) {
    let query;
    let count;
    let direction;
    if (options !== void 0) {
      if (options.query !== void 0) {
        query = options.query;
      }
      if (options.count !== void 0) {
        count = enforceRange_default(options.count, "unsigned long");
      }
      if (options.direction !== void 0) {
        direction = options.direction;
      }
    }
    confirmActiveTransaction(this);
    const range = valueToKeyRange_default(query);
    return this.objectStore.transaction._execRequestAsync({
      operation: this._rawIndex.getAllRecords.bind(this._rawIndex, range, count, direction),
      source: this
    });
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBIndex-count-IDBRequest-any-key
  count(key) {
    confirmActiveTransaction(this);
    if (key === null) {
      key = void 0;
    }
    if (key !== void 0 && !(key instanceof FDBKeyRange_default)) {
      key = FDBKeyRange_default.only(valueToKey_default(key));
    }
    return this.objectStore.transaction._execRequestAsync({
      operation: () => {
        return this._rawIndex.count(key);
      },
      source: this
    });
  }
  get [Symbol.toStringTag]() {
    return "IDBIndex";
  }
};
var FDBIndex_default = FDBIndex;

// ../node_modules/fake-indexeddb/build/esm/lib/canInjectKey.js
var canInjectKey = (keyPath, value) => {
  if (Array.isArray(keyPath)) {
    throw new Error("The key paths used in this section are always strings and never sequences, since it is not possible to create a object store which has a key generator and also has a key path that is a sequence.");
  }
  const identifiers = keyPath.split(".");
  if (identifiers.length === 0) {
    throw new Error("Assert: identifiers is not empty");
  }
  identifiers.pop();
  for (const identifier of identifiers) {
    if (typeof value !== "object" && !Array.isArray(value)) {
      return false;
    }
    const hop = Object.hasOwn(value, identifier);
    if (!hop) {
      return true;
    }
    value = value[identifier];
  }
  return typeof value === "object" || Array.isArray(value);
};
var canInjectKey_default = canInjectKey;

// ../node_modules/fake-indexeddb/build/esm/FDBRecord.js
var FDBRecord = class {
  constructor(key, primaryKey, value) {
    this._key = key;
    this._primaryKey = primaryKey;
    this._value = value;
  }
  get key() {
    return this._key;
  }
  set key(_) {
  }
  get primaryKey() {
    return this._primaryKey;
  }
  set primaryKey(_) {
  }
  get value() {
    return this._value;
  }
  set value(_) {
  }
  get [Symbol.toStringTag]() {
    return "IDBRecord";
  }
};
var FDBRecord_default = FDBRecord;

// ../node_modules/fake-indexeddb/build/esm/lib/binarySearchTree.js
var MAX_TOMBSTONE_FACTOR = 2 / 3;
var EVERYTHING_KEY_RANGE = new FDBKeyRange_default(void 0, void 0, false, false);
var BinarySearchTree = class {
  _numTombstones = 0;
  _numNodes = 0;
  /**
   *
   * @param keysAreUnique - whether keys can be unique, and thus whether we cn skip checking `record.value` when
   * comparing. This is basically used to distinguish ObjectStores (where the value is the entire object, not used
   * as a key) from non-unique Indexes (where both the key and the value are meaningful keys used for sorting)
   */
  constructor(keysAreUnique) {
    this._keysAreUnique = !!keysAreUnique;
  }
  size() {
    return this._numNodes - this._numTombstones;
  }
  get(record) {
    return this._getByComparator(this._root, (otherRecord) => this._compare(record, otherRecord));
  }
  contains(record) {
    return !!this.get(record);
  }
  _compare(a, b) {
    const keyComparison = cmpKeys(a.key, b.key);
    if (keyComparison !== 0) {
      return keyComparison;
    }
    return this._keysAreUnique ? 0 : cmpKeys(a.value, b.value);
  }
  _getByComparator(node, comparator) {
    let current = node;
    while (current) {
      const comparison = comparator(current.record);
      if (comparison < 0) {
        current = current.left;
      } else if (comparison > 0) {
        current = current.right;
      } else {
        return current.record;
      }
    }
  }
  /**
   * Put a new record, and return the overwritten record if an overwrite occurred.
   * @param record
   * @param noOverwrite - throw a ConstraintError in case of overwrite
   */
  put(record, noOverwrite = false) {
    if (!this._root) {
      this._root = {
        record,
        left: void 0,
        right: void 0,
        parent: void 0,
        deleted: false,
        // the root is always black in a red-black tree
        red: false
      };
      this._numNodes++;
      return;
    }
    return this._put(this._root, record, noOverwrite);
  }
  _put(node, record, noOverwrite) {
    const comparison = this._compare(record, node.record);
    if (comparison < 0) {
      if (node.left) {
        return this._put(node.left, record, noOverwrite);
      } else {
        node.left = {
          record,
          left: void 0,
          right: void 0,
          parent: node,
          deleted: false,
          red: true
        };
        this._onNewNodeInserted(node.left);
      }
    } else if (comparison > 0) {
      if (node.right) {
        return this._put(node.right, record, noOverwrite);
      } else {
        node.right = {
          record,
          left: void 0,
          right: void 0,
          parent: node,
          deleted: false,
          red: true
        };
        this._onNewNodeInserted(node.right);
      }
    } else if (node.deleted) {
      node.deleted = false;
      node.record = record;
      this._numTombstones--;
    } else if (noOverwrite) {
      throw new ConstraintError();
    } else {
      const overwrittenRecord = node.record;
      node.record = record;
      return overwrittenRecord;
    }
  }
  delete(record) {
    if (!this._root) {
      return;
    }
    this._delete(this._root, record);
    if (this._numTombstones > this._numNodes * MAX_TOMBSTONE_FACTOR) {
      const records = [...this.getAllRecords()];
      this._root = this._rebuild(records, void 0, false);
      this._numNodes = records.length;
      this._numTombstones = 0;
    }
  }
  _delete(node, record) {
    if (!node) {
      return;
    }
    const comparison = this._compare(record, node.record);
    if (comparison < 0) {
      this._delete(node.left, record);
    } else if (comparison > 0) {
      this._delete(node.right, record);
    } else if (!node.deleted) {
      this._numTombstones++;
      node.deleted = true;
    }
  }
  *getAllRecords(descending = false) {
    yield* this.getRecords(EVERYTHING_KEY_RANGE, descending);
  }
  *getRecords(keyRange, descending = false) {
    yield* this._getRecordsForNode(this._root, keyRange, descending);
  }
  *_getRecordsForNode(node, keyRange, descending = false) {
    if (!node) {
      return;
    }
    yield* this._findRecords(node, keyRange, descending);
  }
  *_findRecords(node, keyRange, descending = false) {
    const {
      lower,
      upper,
      lowerOpen,
      upperOpen
    } = keyRange;
    const {
      record: {
        key
      }
    } = node;
    const lowerComparison = lower === void 0 ? -1 : cmpKeys(lower, key);
    const upperComparison = upper === void 0 ? 1 : cmpKeys(upper, key);
    const moreLeft = this._keysAreUnique ? lowerComparison < 0 : lowerComparison <= 0;
    const moreRight = this._keysAreUnique ? upperComparison > 0 : upperComparison >= 0;
    const moreStart = descending ? moreRight : moreLeft;
    const moreEnd = descending ? moreLeft : moreRight;
    const start = descending ? "right" : "left";
    const end = descending ? "left" : "right";
    const lowerMatches = lowerOpen ? lowerComparison < 0 : lowerComparison <= 0;
    const upperMatches = upperOpen ? upperComparison > 0 : upperComparison >= 0;
    if (moreStart && node[start]) {
      yield* this._findRecords(node[start], keyRange, descending);
    }
    if (lowerMatches && upperMatches && !node.deleted) {
      yield node.record;
    }
    if (moreEnd && node[end]) {
      yield* this._findRecords(node[end], keyRange, descending);
    }
  }
  _onNewNodeInserted(newNode) {
    this._numNodes++;
    this._rebalanceTree(newNode);
  }
  // based on https://en.wikipedia.org/wiki/Red%E2%80%93black_tree#Insertion
  _rebalanceTree(node) {
    let parent = node.parent;
    do {
      if (!parent.red) {
        return;
      }
      const grandparent = parent.parent;
      if (!grandparent) {
        parent.red = false;
        return;
      }
      const parentIsRightChild = parent === grandparent.right;
      const uncle = parentIsRightChild ? grandparent.left : grandparent.right;
      if (!uncle || !uncle.red) {
        if (node === (parentIsRightChild ? parent.left : parent.right)) {
          this._rotateSubtree(parent, parentIsRightChild);
          node = parent;
          parent = parentIsRightChild ? grandparent.right : grandparent.left;
        }
        this._rotateSubtree(grandparent, !parentIsRightChild);
        parent.red = false;
        grandparent.red = true;
        return;
      }
      parent.red = false;
      uncle.red = false;
      grandparent.red = true;
      node = grandparent;
    } while (node.parent ? parent = node.parent : false);
  }
  // based on https://en.wikipedia.org/wiki/Red%E2%80%93black_tree#Implementation
  _rotateSubtree(node, right) {
    const parent = node.parent;
    const newRoot = right ? node.left : node.right;
    const newChild = right ? newRoot.right : newRoot.left;
    node[right ? "left" : "right"] = newChild;
    if (newChild) {
      newChild.parent = node;
    }
    newRoot[right ? "right" : "left"] = node;
    newRoot.parent = parent;
    node.parent = newRoot;
    if (parent) {
      parent[node === parent.right ? "right" : "left"] = newRoot;
    } else {
      this._root = newRoot;
    }
    return newRoot;
  }
  // rebuild the whole tree from scratch, used to avoid too many deletion tombstones accumulating
  _rebuild(records, parent, red, startIndex = 0, endIndex = records.length) {
    const length = endIndex - startIndex;
    if (length <= 0) {
      return void 0;
    }
    const mid = startIndex + (length >>> 1);
    const node = {
      record: records[mid],
      left: void 0,
      right: void 0,
      parent,
      deleted: false,
      red
    };
    const left = this._rebuild(records, node, !red, startIndex, mid);
    const right = this._rebuild(records, node, !red, mid + 1, endIndex);
    node.left = left;
    node.right = right;
    return node;
  }
};

// ../node_modules/fake-indexeddb/build/esm/lib/RecordStore.js
var RecordStore = class {
  constructor(keysAreUnique) {
    this.keysAreUnique = keysAreUnique;
    this.records = new BinarySearchTree(this.keysAreUnique);
  }
  get(key) {
    const range = key instanceof FDBKeyRange_default ? key : FDBKeyRange_default.only(key);
    return this.records.getRecords(range).next().value;
  }
  /**
   * Put a new record, and return the overwritten record if an overwrite occurred.
   * @param newRecord
   * @param noOverwrite - throw a ConstraintError in case of overwrite
   */
  put(newRecord, noOverwrite = false) {
    return this.records.put(newRecord, noOverwrite);
  }
  delete(key) {
    const range = key instanceof FDBKeyRange_default ? key : FDBKeyRange_default.only(key);
    const deletedRecords = [...this.records.getRecords(range)];
    for (const record of deletedRecords) {
      this.records.delete(record);
    }
    return deletedRecords;
  }
  /**
   * Delete the record with this key and this value, if there is one. Used by indexes, where the value is the primary
   * key of the object store record that the index record points to.
   */
  deleteByKeyAndValue(key, value) {
    const record = this.records.get({
      key,
      value
    });
    if (record !== void 0 && cmpKeys(record.value, value) === 0) {
      this.records.delete(record);
    }
  }
  clear() {
    const deletedRecords = [...this.records.getAllRecords()];
    this.records = new BinarySearchTree(this.keysAreUnique);
    return deletedRecords;
  }
  values(range, direction = "next") {
    const descending = direction === "prev" || direction === "prevunique";
    const records = range ? this.records.getRecords(range, descending) : this.records.getAllRecords(descending);
    return {
      [Symbol.iterator]: () => {
        const next = () => {
          return records.next();
        };
        if (direction === "next" || direction === "prev") {
          return {
            next
          };
        }
        if (direction === "nextunique") {
          let previousValue = void 0;
          return {
            next: () => {
              let current2 = next();
              while (!current2.done && previousValue !== void 0 && cmpKeys(previousValue.key, current2.value.key) === 0) {
                current2 = next();
              }
              previousValue = current2.value;
              return current2;
            }
          };
        }
        let current = next();
        let nextResult = next();
        return {
          next: () => {
            while (!nextResult.done && cmpKeys(current.value.key, nextResult.value.key) === 0) {
              current = nextResult;
              nextResult = next();
            }
            const result = current;
            current = nextResult;
            nextResult = next();
            return result;
          }
        };
      }
    };
  }
  size() {
    return this.records.size();
  }
};
var RecordStore_default = RecordStore;

// ../node_modules/fake-indexeddb/build/esm/lib/Index.js
var Index = class {
  deleted = false;
  // Initialized should be used to decide whether to throw an error or abort the versionchange transaction when there is a
  // constraint
  initialized = false;
  constructor(rawObjectStore, name, keyPath, multiEntry, unique) {
    this.rawObjectStore = rawObjectStore;
    this.name = name;
    this.keyPath = keyPath;
    this.multiEntry = multiEntry;
    this.unique = unique;
    this.records = new RecordStore_default(unique);
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-retrieving-a-value-from-an-index
  getKey(key) {
    const record = this.records.get(key);
    return record !== void 0 ? record.value : void 0;
  }
  // http://w3c.github.io/IndexedDB/#retrieve-multiple-referenced-values-from-an-index
  getAllKeys(range, count, direction) {
    if (count === void 0 || count === 0) {
      count = Infinity;
    }
    const records = [];
    for (const record of this.records.values(range, direction)) {
      records.push(structuredClone(record.value));
      if (records.length >= count) {
        break;
      }
    }
    return records;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#index-referenced-value-retrieval-operation
  getValue(key) {
    const record = this.records.get(key);
    return record !== void 0 ? this.rawObjectStore.getValue(record.value) : void 0;
  }
  // http://w3c.github.io/IndexedDB/#retrieve-multiple-referenced-values-from-an-index
  getAllValues(range, count, direction) {
    if (count === void 0 || count === 0) {
      count = Infinity;
    }
    const records = [];
    for (const record of this.records.values(range, direction)) {
      records.push(this.rawObjectStore.getValue(record.value));
      if (records.length >= count) {
        break;
      }
    }
    return records;
  }
  // https://www.w3.org/TR/IndexedDB/#dom-idbindex-getallrecords
  getAllRecords(range, count, direction) {
    if (count === void 0 || count === 0) {
      count = Infinity;
    }
    const records = [];
    for (const record of this.records.values(range, direction)) {
      records.push(new FDBRecord_default(structuredClone(record.key), structuredClone(this.rawObjectStore.getKey(record.value)), this.rawObjectStore.getValue(record.value)));
      if (records.length >= count) {
        break;
      }
    }
    return records;
  }
  // The index key that an object store record with this value is stored under, or undefined if the value does not
  // belong in this index. For a multiEntry index given an array, this is the array of individual index keys (invalid
  // and duplicate elements removed). Shared by storeRecord and deleteRecord so that deletion finds exactly what
  // insertion stored.
  getIndexKey(value) {
    let indexKey;
    try {
      indexKey = extractKey_default(this.keyPath, value).key;
    } catch (err) {
      if (err.name === "DataError") {
        return;
      }
      throw err;
    }
    if (!this.multiEntry || !Array.isArray(indexKey)) {
      try {
        return valueToKey_default(indexKey);
      } catch (e) {
        return;
      }
    }
    const keep = [];
    for (const part of indexKey) {
      if (keep.indexOf(part) < 0) {
        try {
          keep.push(valueToKey_default(part));
        } catch (err) {
        }
      }
    }
    return keep;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-storing-a-record-into-an-object-store (step 7)
  storeRecord(newRecord) {
    const indexKey = this.getIndexKey(newRecord.value);
    if (indexKey === void 0) {
      return;
    }
    if (!this.multiEntry || !Array.isArray(indexKey)) {
      if (this.unique) {
        const existingRecord = this.records.get(indexKey);
        if (existingRecord) {
          throw new ConstraintError();
        }
      }
      this.records.put({
        key: indexKey,
        value: newRecord.key
      });
    } else {
      if (this.unique) {
        for (const individualIndexKey of indexKey) {
          const existingRecord = this.records.get(individualIndexKey);
          if (existingRecord) {
            throw new ConstraintError();
          }
        }
      }
      for (const individualIndexKey of indexKey) {
        this.records.put({
          key: individualIndexKey,
          value: newRecord.key
        });
      }
    }
  }
  // Remove the index records that storeRecord created for this object store record. Looking them up by index key is
  // O(log n) per index record, where scanning the whole index for records pointing at this primary key is O(n).
  deleteRecord(record) {
    const indexKey = this.getIndexKey(record.value);
    if (indexKey === void 0) {
      return;
    }
    if (!this.multiEntry || !Array.isArray(indexKey)) {
      this.records.deleteByKeyAndValue(indexKey, record.key);
    } else {
      for (const individualIndexKey of indexKey) {
        this.records.deleteByKeyAndValue(individualIndexKey, record.key);
      }
    }
  }
  initialize(transaction) {
    if (this.initialized) {
      throw new Error("Index already initialized");
    }
    transaction._execRequestAsync({
      operation: () => {
        try {
          for (const record of this.rawObjectStore.records.values()) {
            this.storeRecord(record);
          }
          this.initialized = true;
        } catch (err) {
          transaction._abort(err.name);
        }
      },
      source: null
    });
  }
  count(range) {
    let count = 0;
    for (const record of this.records.values(range)) {
      count += 1;
    }
    return count;
  }
};
var Index_default = Index;

// ../node_modules/fake-indexeddb/build/esm/lib/validateKeyPath.js
var validateKeyPath = (keyPath, parent) => {
  if (keyPath !== void 0 && keyPath !== null && typeof keyPath !== "string" && keyPath.toString && (parent === "array" || !Array.isArray(keyPath))) {
    keyPath = keyPath.toString();
  }
  if (typeof keyPath === "string") {
    if (keyPath === "" && parent !== "string") {
      return;
    }
    try {
      const validIdentifierRegex = (
        // eslint-disable-next-line no-misleading-character-class
        /^(?:[$A-Z_a-z\xAA\xB5\xBA\xC0-\xD6\xD8-\xF6\xF8-\u02C1\u02C6-\u02D1\u02E0-\u02E4\u02EC\u02EE\u0370-\u0374\u0376\u0377\u037A-\u037D\u037F\u0386\u0388-\u038A\u038C\u038E-\u03A1\u03A3-\u03F5\u03F7-\u0481\u048A-\u052F\u0531-\u0556\u0559\u0561-\u0587\u05D0-\u05EA\u05F0-\u05F2\u0620-\u064A\u066E\u066F\u0671-\u06D3\u06D5\u06E5\u06E6\u06EE\u06EF\u06FA-\u06FC\u06FF\u0710\u0712-\u072F\u074D-\u07A5\u07B1\u07CA-\u07EA\u07F4\u07F5\u07FA\u0800-\u0815\u081A\u0824\u0828\u0840-\u0858\u08A0-\u08B2\u0904-\u0939\u093D\u0950\u0958-\u0961\u0971-\u0980\u0985-\u098C\u098F\u0990\u0993-\u09A8\u09AA-\u09B0\u09B2\u09B6-\u09B9\u09BD\u09CE\u09DC\u09DD\u09DF-\u09E1\u09F0\u09F1\u0A05-\u0A0A\u0A0F\u0A10\u0A13-\u0A28\u0A2A-\u0A30\u0A32\u0A33\u0A35\u0A36\u0A38\u0A39\u0A59-\u0A5C\u0A5E\u0A72-\u0A74\u0A85-\u0A8D\u0A8F-\u0A91\u0A93-\u0AA8\u0AAA-\u0AB0\u0AB2\u0AB3\u0AB5-\u0AB9\u0ABD\u0AD0\u0AE0\u0AE1\u0B05-\u0B0C\u0B0F\u0B10\u0B13-\u0B28\u0B2A-\u0B30\u0B32\u0B33\u0B35-\u0B39\u0B3D\u0B5C\u0B5D\u0B5F-\u0B61\u0B71\u0B83\u0B85-\u0B8A\u0B8E-\u0B90\u0B92-\u0B95\u0B99\u0B9A\u0B9C\u0B9E\u0B9F\u0BA3\u0BA4\u0BA8-\u0BAA\u0BAE-\u0BB9\u0BD0\u0C05-\u0C0C\u0C0E-\u0C10\u0C12-\u0C28\u0C2A-\u0C39\u0C3D\u0C58\u0C59\u0C60\u0C61\u0C85-\u0C8C\u0C8E-\u0C90\u0C92-\u0CA8\u0CAA-\u0CB3\u0CB5-\u0CB9\u0CBD\u0CDE\u0CE0\u0CE1\u0CF1\u0CF2\u0D05-\u0D0C\u0D0E-\u0D10\u0D12-\u0D3A\u0D3D\u0D4E\u0D60\u0D61\u0D7A-\u0D7F\u0D85-\u0D96\u0D9A-\u0DB1\u0DB3-\u0DBB\u0DBD\u0DC0-\u0DC6\u0E01-\u0E30\u0E32\u0E33\u0E40-\u0E46\u0E81\u0E82\u0E84\u0E87\u0E88\u0E8A\u0E8D\u0E94-\u0E97\u0E99-\u0E9F\u0EA1-\u0EA3\u0EA5\u0EA7\u0EAA\u0EAB\u0EAD-\u0EB0\u0EB2\u0EB3\u0EBD\u0EC0-\u0EC4\u0EC6\u0EDC-\u0EDF\u0F00\u0F40-\u0F47\u0F49-\u0F6C\u0F88-\u0F8C\u1000-\u102A\u103F\u1050-\u1055\u105A-\u105D\u1061\u1065\u1066\u106E-\u1070\u1075-\u1081\u108E\u10A0-\u10C5\u10C7\u10CD\u10D0-\u10FA\u10FC-\u1248\u124A-\u124D\u1250-\u1256\u1258\u125A-\u125D\u1260-\u1288\u128A-\u128D\u1290-\u12B0\u12B2-\u12B5\u12B8-\u12BE\u12C0\u12C2-\u12C5\u12C8-\u12D6\u12D8-\u1310\u1312-\u1315\u1318-\u135A\u1380-\u138F\u13A0-\u13F4\u1401-\u166C\u166F-\u167F\u1681-\u169A\u16A0-\u16EA\u16EE-\u16F8\u1700-\u170C\u170E-\u1711\u1720-\u1731\u1740-\u1751\u1760-\u176C\u176E-\u1770\u1780-\u17B3\u17D7\u17DC\u1820-\u1877\u1880-\u18A8\u18AA\u18B0-\u18F5\u1900-\u191E\u1950-\u196D\u1970-\u1974\u1980-\u19AB\u19C1-\u19C7\u1A00-\u1A16\u1A20-\u1A54\u1AA7\u1B05-\u1B33\u1B45-\u1B4B\u1B83-\u1BA0\u1BAE\u1BAF\u1BBA-\u1BE5\u1C00-\u1C23\u1C4D-\u1C4F\u1C5A-\u1C7D\u1CE9-\u1CEC\u1CEE-\u1CF1\u1CF5\u1CF6\u1D00-\u1DBF\u1E00-\u1F15\u1F18-\u1F1D\u1F20-\u1F45\u1F48-\u1F4D\u1F50-\u1F57\u1F59\u1F5B\u1F5D\u1F5F-\u1F7D\u1F80-\u1FB4\u1FB6-\u1FBC\u1FBE\u1FC2-\u1FC4\u1FC6-\u1FCC\u1FD0-\u1FD3\u1FD6-\u1FDB\u1FE0-\u1FEC\u1FF2-\u1FF4\u1FF6-\u1FFC\u2071\u207F\u2090-\u209C\u2102\u2107\u210A-\u2113\u2115\u2119-\u211D\u2124\u2126\u2128\u212A-\u212D\u212F-\u2139\u213C-\u213F\u2145-\u2149\u214E\u2160-\u2188\u2C00-\u2C2E\u2C30-\u2C5E\u2C60-\u2CE4\u2CEB-\u2CEE\u2CF2\u2CF3\u2D00-\u2D25\u2D27\u2D2D\u2D30-\u2D67\u2D6F\u2D80-\u2D96\u2DA0-\u2DA6\u2DA8-\u2DAE\u2DB0-\u2DB6\u2DB8-\u2DBE\u2DC0-\u2DC6\u2DC8-\u2DCE\u2DD0-\u2DD6\u2DD8-\u2DDE\u2E2F\u3005-\u3007\u3021-\u3029\u3031-\u3035\u3038-\u303C\u3041-\u3096\u309D-\u309F\u30A1-\u30FA\u30FC-\u30FF\u3105-\u312D\u3131-\u318E\u31A0-\u31BA\u31F0-\u31FF\u3400-\u4DB5\u4E00-\u9FCC\uA000-\uA48C\uA4D0-\uA4FD\uA500-\uA60C\uA610-\uA61F\uA62A\uA62B\uA640-\uA66E\uA67F-\uA69D\uA6A0-\uA6EF\uA717-\uA71F\uA722-\uA788\uA78B-\uA78E\uA790-\uA7AD\uA7B0\uA7B1\uA7F7-\uA801\uA803-\uA805\uA807-\uA80A\uA80C-\uA822\uA840-\uA873\uA882-\uA8B3\uA8F2-\uA8F7\uA8FB\uA90A-\uA925\uA930-\uA946\uA960-\uA97C\uA984-\uA9B2\uA9CF\uA9E0-\uA9E4\uA9E6-\uA9EF\uA9FA-\uA9FE\uAA00-\uAA28\uAA40-\uAA42\uAA44-\uAA4B\uAA60-\uAA76\uAA7A\uAA7E-\uAAAF\uAAB1\uAAB5\uAAB6\uAAB9-\uAABD\uAAC0\uAAC2\uAADB-\uAADD\uAAE0-\uAAEA\uAAF2-\uAAF4\uAB01-\uAB06\uAB09-\uAB0E\uAB11-\uAB16\uAB20-\uAB26\uAB28-\uAB2E\uAB30-\uAB5A\uAB5C-\uAB5F\uAB64\uAB65\uABC0-\uABE2\uAC00-\uD7A3\uD7B0-\uD7C6\uD7CB-\uD7FB\uF900-\uFA6D\uFA70-\uFAD9\uFB00-\uFB06\uFB13-\uFB17\uFB1D\uFB1F-\uFB28\uFB2A-\uFB36\uFB38-\uFB3C\uFB3E\uFB40\uFB41\uFB43\uFB44\uFB46-\uFBB1\uFBD3-\uFD3D\uFD50-\uFD8F\uFD92-\uFDC7\uFDF0-\uFDFB\uFE70-\uFE74\uFE76-\uFEFC\uFF21-\uFF3A\uFF41-\uFF5A\uFF66-\uFFBE\uFFC2-\uFFC7\uFFCA-\uFFCF\uFFD2-\uFFD7\uFFDA-\uFFDC])(?:[$0-9A-Z_a-z\xAA\xB5\xBA\xC0-\xD6\xD8-\xF6\xF8-\u02C1\u02C6-\u02D1\u02E0-\u02E4\u02EC\u02EE\u0300-\u0374\u0376\u0377\u037A-\u037D\u037F\u0386\u0388-\u038A\u038C\u038E-\u03A1\u03A3-\u03F5\u03F7-\u0481\u0483-\u0487\u048A-\u052F\u0531-\u0556\u0559\u0561-\u0587\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u05D0-\u05EA\u05F0-\u05F2\u0610-\u061A\u0620-\u0669\u066E-\u06D3\u06D5-\u06DC\u06DF-\u06E8\u06EA-\u06FC\u06FF\u0710-\u074A\u074D-\u07B1\u07C0-\u07F5\u07FA\u0800-\u082D\u0840-\u085B\u08A0-\u08B2\u08E4-\u0963\u0966-\u096F\u0971-\u0983\u0985-\u098C\u098F\u0990\u0993-\u09A8\u09AA-\u09B0\u09B2\u09B6-\u09B9\u09BC-\u09C4\u09C7\u09C8\u09CB-\u09CE\u09D7\u09DC\u09DD\u09DF-\u09E3\u09E6-\u09F1\u0A01-\u0A03\u0A05-\u0A0A\u0A0F\u0A10\u0A13-\u0A28\u0A2A-\u0A30\u0A32\u0A33\u0A35\u0A36\u0A38\u0A39\u0A3C\u0A3E-\u0A42\u0A47\u0A48\u0A4B-\u0A4D\u0A51\u0A59-\u0A5C\u0A5E\u0A66-\u0A75\u0A81-\u0A83\u0A85-\u0A8D\u0A8F-\u0A91\u0A93-\u0AA8\u0AAA-\u0AB0\u0AB2\u0AB3\u0AB5-\u0AB9\u0ABC-\u0AC5\u0AC7-\u0AC9\u0ACB-\u0ACD\u0AD0\u0AE0-\u0AE3\u0AE6-\u0AEF\u0B01-\u0B03\u0B05-\u0B0C\u0B0F\u0B10\u0B13-\u0B28\u0B2A-\u0B30\u0B32\u0B33\u0B35-\u0B39\u0B3C-\u0B44\u0B47\u0B48\u0B4B-\u0B4D\u0B56\u0B57\u0B5C\u0B5D\u0B5F-\u0B63\u0B66-\u0B6F\u0B71\u0B82\u0B83\u0B85-\u0B8A\u0B8E-\u0B90\u0B92-\u0B95\u0B99\u0B9A\u0B9C\u0B9E\u0B9F\u0BA3\u0BA4\u0BA8-\u0BAA\u0BAE-\u0BB9\u0BBE-\u0BC2\u0BC6-\u0BC8\u0BCA-\u0BCD\u0BD0\u0BD7\u0BE6-\u0BEF\u0C00-\u0C03\u0C05-\u0C0C\u0C0E-\u0C10\u0C12-\u0C28\u0C2A-\u0C39\u0C3D-\u0C44\u0C46-\u0C48\u0C4A-\u0C4D\u0C55\u0C56\u0C58\u0C59\u0C60-\u0C63\u0C66-\u0C6F\u0C81-\u0C83\u0C85-\u0C8C\u0C8E-\u0C90\u0C92-\u0CA8\u0CAA-\u0CB3\u0CB5-\u0CB9\u0CBC-\u0CC4\u0CC6-\u0CC8\u0CCA-\u0CCD\u0CD5\u0CD6\u0CDE\u0CE0-\u0CE3\u0CE6-\u0CEF\u0CF1\u0CF2\u0D01-\u0D03\u0D05-\u0D0C\u0D0E-\u0D10\u0D12-\u0D3A\u0D3D-\u0D44\u0D46-\u0D48\u0D4A-\u0D4E\u0D57\u0D60-\u0D63\u0D66-\u0D6F\u0D7A-\u0D7F\u0D82\u0D83\u0D85-\u0D96\u0D9A-\u0DB1\u0DB3-\u0DBB\u0DBD\u0DC0-\u0DC6\u0DCA\u0DCF-\u0DD4\u0DD6\u0DD8-\u0DDF\u0DE6-\u0DEF\u0DF2\u0DF3\u0E01-\u0E3A\u0E40-\u0E4E\u0E50-\u0E59\u0E81\u0E82\u0E84\u0E87\u0E88\u0E8A\u0E8D\u0E94-\u0E97\u0E99-\u0E9F\u0EA1-\u0EA3\u0EA5\u0EA7\u0EAA\u0EAB\u0EAD-\u0EB9\u0EBB-\u0EBD\u0EC0-\u0EC4\u0EC6\u0EC8-\u0ECD\u0ED0-\u0ED9\u0EDC-\u0EDF\u0F00\u0F18\u0F19\u0F20-\u0F29\u0F35\u0F37\u0F39\u0F3E-\u0F47\u0F49-\u0F6C\u0F71-\u0F84\u0F86-\u0F97\u0F99-\u0FBC\u0FC6\u1000-\u1049\u1050-\u109D\u10A0-\u10C5\u10C7\u10CD\u10D0-\u10FA\u10FC-\u1248\u124A-\u124D\u1250-\u1256\u1258\u125A-\u125D\u1260-\u1288\u128A-\u128D\u1290-\u12B0\u12B2-\u12B5\u12B8-\u12BE\u12C0\u12C2-\u12C5\u12C8-\u12D6\u12D8-\u1310\u1312-\u1315\u1318-\u135A\u135D-\u135F\u1380-\u138F\u13A0-\u13F4\u1401-\u166C\u166F-\u167F\u1681-\u169A\u16A0-\u16EA\u16EE-\u16F8\u1700-\u170C\u170E-\u1714\u1720-\u1734\u1740-\u1753\u1760-\u176C\u176E-\u1770\u1772\u1773\u1780-\u17D3\u17D7\u17DC\u17DD\u17E0-\u17E9\u180B-\u180D\u1810-\u1819\u1820-\u1877\u1880-\u18AA\u18B0-\u18F5\u1900-\u191E\u1920-\u192B\u1930-\u193B\u1946-\u196D\u1970-\u1974\u1980-\u19AB\u19B0-\u19C9\u19D0-\u19D9\u1A00-\u1A1B\u1A20-\u1A5E\u1A60-\u1A7C\u1A7F-\u1A89\u1A90-\u1A99\u1AA7\u1AB0-\u1ABD\u1B00-\u1B4B\u1B50-\u1B59\u1B6B-\u1B73\u1B80-\u1BF3\u1C00-\u1C37\u1C40-\u1C49\u1C4D-\u1C7D\u1CD0-\u1CD2\u1CD4-\u1CF6\u1CF8\u1CF9\u1D00-\u1DF5\u1DFC-\u1F15\u1F18-\u1F1D\u1F20-\u1F45\u1F48-\u1F4D\u1F50-\u1F57\u1F59\u1F5B\u1F5D\u1F5F-\u1F7D\u1F80-\u1FB4\u1FB6-\u1FBC\u1FBE\u1FC2-\u1FC4\u1FC6-\u1FCC\u1FD0-\u1FD3\u1FD6-\u1FDB\u1FE0-\u1FEC\u1FF2-\u1FF4\u1FF6-\u1FFC\u200C\u200D\u203F\u2040\u2054\u2071\u207F\u2090-\u209C\u20D0-\u20DC\u20E1\u20E5-\u20F0\u2102\u2107\u210A-\u2113\u2115\u2119-\u211D\u2124\u2126\u2128\u212A-\u212D\u212F-\u2139\u213C-\u213F\u2145-\u2149\u214E\u2160-\u2188\u2C00-\u2C2E\u2C30-\u2C5E\u2C60-\u2CE4\u2CEB-\u2CF3\u2D00-\u2D25\u2D27\u2D2D\u2D30-\u2D67\u2D6F\u2D7F-\u2D96\u2DA0-\u2DA6\u2DA8-\u2DAE\u2DB0-\u2DB6\u2DB8-\u2DBE\u2DC0-\u2DC6\u2DC8-\u2DCE\u2DD0-\u2DD6\u2DD8-\u2DDE\u2DE0-\u2DFF\u2E2F\u3005-\u3007\u3021-\u302F\u3031-\u3035\u3038-\u303C\u3041-\u3096\u3099\u309A\u309D-\u309F\u30A1-\u30FA\u30FC-\u30FF\u3105-\u312D\u3131-\u318E\u31A0-\u31BA\u31F0-\u31FF\u3400-\u4DB5\u4E00-\u9FCC\uA000-\uA48C\uA4D0-\uA4FD\uA500-\uA60C\uA610-\uA62B\uA640-\uA66F\uA674-\uA67D\uA67F-\uA69D\uA69F-\uA6F1\uA717-\uA71F\uA722-\uA788\uA78B-\uA78E\uA790-\uA7AD\uA7B0\uA7B1\uA7F7-\uA827\uA840-\uA873\uA880-\uA8C4\uA8D0-\uA8D9\uA8E0-\uA8F7\uA8FB\uA900-\uA92D\uA930-\uA953\uA960-\uA97C\uA980-\uA9C0\uA9CF-\uA9D9\uA9E0-\uA9FE\uAA00-\uAA36\uAA40-\uAA4D\uAA50-\uAA59\uAA60-\uAA76\uAA7A-\uAAC2\uAADB-\uAADD\uAAE0-\uAAEF\uAAF2-\uAAF6\uAB01-\uAB06\uAB09-\uAB0E\uAB11-\uAB16\uAB20-\uAB26\uAB28-\uAB2E\uAB30-\uAB5A\uAB5C-\uAB5F\uAB64\uAB65\uABC0-\uABEA\uABEC\uABED\uABF0-\uABF9\uAC00-\uD7A3\uD7B0-\uD7C6\uD7CB-\uD7FB\uF900-\uFA6D\uFA70-\uFAD9\uFB00-\uFB06\uFB13-\uFB17\uFB1D-\uFB28\uFB2A-\uFB36\uFB38-\uFB3C\uFB3E\uFB40\uFB41\uFB43\uFB44\uFB46-\uFBB1\uFBD3-\uFD3D\uFD50-\uFD8F\uFD92-\uFDC7\uFDF0-\uFDFB\uFE00-\uFE0F\uFE20-\uFE2D\uFE33\uFE34\uFE4D-\uFE4F\uFE70-\uFE74\uFE76-\uFEFC\uFF10-\uFF19\uFF21-\uFF3A\uFF3F\uFF41-\uFF5A\uFF66-\uFFBE\uFFC2-\uFFC7\uFFCA-\uFFCF\uFFD2-\uFFD7\uFFDA-\uFFDC])*$/
      );
      if (keyPath.length >= 1 && validIdentifierRegex.test(keyPath)) {
        return;
      }
    } catch (err) {
      throw new SyntaxError(err.message);
    }
    if (keyPath.indexOf(" ") >= 0) {
      throw new SyntaxError("The keypath argument contains an invalid key path (no spaces allowed).");
    }
  }
  if (Array.isArray(keyPath) && keyPath.length > 0) {
    if (parent) {
      throw new SyntaxError("The keypath argument contains an invalid key path (nested arrays).");
    }
    for (const part of keyPath) {
      validateKeyPath(part, "array");
    }
    return;
  } else if (typeof keyPath === "string" && keyPath.indexOf(".") >= 0) {
    keyPath = keyPath.split(".");
    for (const part of keyPath) {
      validateKeyPath(part, "string");
    }
    return;
  }
  throw new SyntaxError();
};
var validateKeyPath_default = validateKeyPath;

// ../node_modules/fake-indexeddb/build/esm/FDBObjectStore.js
var confirmActiveTransaction2 = (objectStore) => {
  if (objectStore._rawObjectStore.deleted) {
    throw new InvalidStateError();
  }
  if (objectStore.transaction._state !== "active") {
    throw new TransactionInactiveError();
  }
};
var buildRecordAddPut = (objectStore, value, key) => {
  confirmActiveTransaction2(objectStore);
  if (objectStore.transaction.mode === "readonly") {
    throw new ReadOnlyError();
  }
  if (objectStore.keyPath !== null) {
    if (key !== void 0) {
      throw new DataError();
    }
  }
  const clone = cloneValueForInsertion(value, objectStore.transaction);
  if (objectStore.keyPath !== null) {
    const tempKey = extractKey_default(objectStore.keyPath, clone);
    if (tempKey.type === "found") {
      valueToKey_default(tempKey.key);
    } else {
      if (!objectStore._rawObjectStore.keyGenerator) {
        throw new DataError();
      } else if (!canInjectKey_default(objectStore.keyPath, clone)) {
        throw new DataError();
      }
    }
  }
  if (objectStore.keyPath === null && objectStore._rawObjectStore.keyGenerator === null && key === void 0) {
    throw new DataError();
  }
  if (key !== void 0) {
    key = valueToKey_default(key);
  }
  return {
    key,
    value: clone
  };
};
var FDBObjectStore = class {
  _indexesCache = /* @__PURE__ */ new Map();
  constructor(transaction, rawObjectStore) {
    this._rawObjectStore = rawObjectStore;
    this._name = rawObjectStore.name;
    this.keyPath = getKeyPath(rawObjectStore.keyPath);
    this.autoIncrement = rawObjectStore.autoIncrement;
    this.transaction = transaction;
    this.indexNames = new FakeDOMStringList_default(...Array.from(rawObjectStore.rawIndexes.keys()).sort());
  }
  get name() {
    return this._name;
  }
  // http://w3c.github.io/IndexedDB/#dom-idbobjectstore-name
  set name(name) {
    const transaction = this.transaction;
    if (!transaction.db._runningVersionchangeTransaction) {
      throw transaction._state === "active" ? new InvalidStateError() : new TransactionInactiveError();
    }
    confirmActiveTransaction2(this);
    name = String(name);
    if (name === this._name) {
      return;
    }
    if (this._rawObjectStore.rawDatabase.rawObjectStores.has(name)) {
      throw new ConstraintError();
    }
    const oldName = this._name;
    const oldObjectStoreNames = [...transaction.db.objectStoreNames];
    this._name = name;
    this._rawObjectStore.name = name;
    this.transaction._objectStoresCache.delete(oldName);
    this.transaction._objectStoresCache.set(name, this);
    this._rawObjectStore.rawDatabase.rawObjectStores.delete(oldName);
    this._rawObjectStore.rawDatabase.rawObjectStores.set(name, this._rawObjectStore);
    transaction.db.objectStoreNames = new FakeDOMStringList_default(...Array.from(this._rawObjectStore.rawDatabase.rawObjectStores.keys()).filter((objectStoreName) => {
      const objectStore = this._rawObjectStore.rawDatabase.rawObjectStores.get(objectStoreName);
      return objectStore && !objectStore.deleted;
    }).sort());
    const oldScope = new Set(transaction._scope);
    const oldTransactionObjectStoreNames = [...transaction.objectStoreNames];
    this.transaction._scope.delete(oldName);
    transaction._scope.add(name);
    transaction.objectStoreNames = new FakeDOMStringList_default(...Array.from(transaction._scope).sort());
    if (!this.transaction._createdObjectStores.has(this._rawObjectStore)) {
      transaction._rollbackLog.push(() => {
        this._name = oldName;
        this._rawObjectStore.name = oldName;
        this.transaction._objectStoresCache.delete(name);
        this.transaction._objectStoresCache.set(oldName, this);
        this._rawObjectStore.rawDatabase.rawObjectStores.delete(name);
        this._rawObjectStore.rawDatabase.rawObjectStores.set(oldName, this._rawObjectStore);
        transaction.db.objectStoreNames = new FakeDOMStringList_default(...oldObjectStoreNames);
        transaction._scope = oldScope;
        transaction.objectStoreNames = new FakeDOMStringList_default(...oldTransactionObjectStoreNames);
      });
    }
  }
  put(value, key) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    const record = buildRecordAddPut(this, value, key);
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.storeRecord.bind(this._rawObjectStore, record, false, this.transaction._rollbackLog),
      source: this
    });
  }
  add(value, key) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    const record = buildRecordAddPut(this, value, key);
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.storeRecord.bind(this._rawObjectStore, record, true, this.transaction._rollbackLog),
      source: this
    });
  }
  delete(key) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    confirmActiveTransaction2(this);
    if (this.transaction.mode === "readonly") {
      throw new ReadOnlyError();
    }
    if (!(key instanceof FDBKeyRange_default)) {
      key = valueToKey_default(key);
    }
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.deleteRecord.bind(this._rawObjectStore, key, this.transaction._rollbackLog),
      source: this
    });
  }
  get(key) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    confirmActiveTransaction2(this);
    if (!(key instanceof FDBKeyRange_default)) {
      key = valueToKey_default(key);
    }
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.getValue.bind(this._rawObjectStore, key),
      source: this
    });
  }
  // http://w3c.github.io/IndexedDB/#dom-idbobjectstore-getall
  getAll(queryOrOptions, count) {
    const options = extractGetAllOptions_default(queryOrOptions, count, arguments.length);
    confirmActiveTransaction2(this);
    const range = valueToKeyRange_default(options.query);
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.getAllValues.bind(this._rawObjectStore, range, options.count, options.direction),
      source: this
    });
  }
  // http://w3c.github.io/IndexedDB/#dom-idbobjectstore-getkey
  getKey(key) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    confirmActiveTransaction2(this);
    if (!(key instanceof FDBKeyRange_default)) {
      key = valueToKey_default(key);
    }
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.getKey.bind(this._rawObjectStore, key),
      source: this
    });
  }
  // http://w3c.github.io/IndexedDB/#dom-idbobjectstore-getallkeys
  getAllKeys(queryOrOptions, count) {
    const options = extractGetAllOptions_default(queryOrOptions, count, arguments.length);
    confirmActiveTransaction2(this);
    const range = valueToKeyRange_default(options.query);
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.getAllKeys.bind(this._rawObjectStore, range, options.count, options.direction),
      source: this
    });
  }
  // https://www.w3.org/TR/IndexedDB/#dom-idbobjectstore-getallrecords
  getAllRecords(options) {
    let query;
    let count;
    let direction;
    if (options !== void 0) {
      if (options.query !== void 0) {
        query = options.query;
      }
      if (options.count !== void 0) {
        count = enforceRange_default(options.count, "unsigned long");
      }
      if (options.direction !== void 0) {
        direction = options.direction;
      }
    }
    confirmActiveTransaction2(this);
    const range = valueToKeyRange_default(query);
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.getAllRecords.bind(this._rawObjectStore, range, count, direction),
      source: this
    });
  }
  clear() {
    confirmActiveTransaction2(this);
    if (this.transaction.mode === "readonly") {
      throw new ReadOnlyError();
    }
    return this.transaction._execRequestAsync({
      operation: this._rawObjectStore.clear.bind(this._rawObjectStore, this.transaction._rollbackLog),
      source: this
    });
  }
  openCursor(range, direction) {
    confirmActiveTransaction2(this);
    if (range === null) {
      range = void 0;
    }
    if (range !== void 0 && !(range instanceof FDBKeyRange_default)) {
      range = FDBKeyRange_default.only(valueToKey_default(range));
    }
    const request = new FDBRequest_default();
    request.source = this;
    request.transaction = this.transaction;
    const cursor = new FDBCursorWithValue_default(this, range, direction, request);
    return this.transaction._execRequestAsync({
      operation: cursor._iterate.bind(cursor),
      request,
      source: this
    });
  }
  openKeyCursor(range, direction) {
    confirmActiveTransaction2(this);
    if (range === null) {
      range = void 0;
    }
    if (range !== void 0 && !(range instanceof FDBKeyRange_default)) {
      range = FDBKeyRange_default.only(valueToKey_default(range));
    }
    const request = new FDBRequest_default();
    request.source = this;
    request.transaction = this.transaction;
    const cursor = new FDBCursor_default(this, range, direction, request, true);
    return this.transaction._execRequestAsync({
      operation: cursor._iterate.bind(cursor),
      request,
      source: this
    });
  }
  // tslint:-next-line max-line-length
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBObjectStore-createIndex-IDBIndex-DOMString-name-DOMString-sequence-DOMString--keyPath-IDBIndexParameters-optionalParameters
  createIndex(name, keyPath, optionalParameters = {}) {
    if (arguments.length < 2) {
      throw new TypeError();
    }
    const multiEntry = optionalParameters.multiEntry !== void 0 ? optionalParameters.multiEntry : false;
    const unique = optionalParameters.unique !== void 0 ? optionalParameters.unique : false;
    if (this.transaction.mode !== "versionchange") {
      throw new InvalidStateError();
    }
    confirmActiveTransaction2(this);
    if (this.indexNames.contains(name)) {
      throw new ConstraintError();
    }
    validateKeyPath_default(keyPath);
    if (Array.isArray(keyPath) && multiEntry) {
      throw new InvalidAccessError();
    }
    const indexNames = [...this.indexNames];
    const index = new Index_default(this._rawObjectStore, name, keyPath, multiEntry, unique);
    this.indexNames._push(name);
    this.indexNames._sort();
    this.transaction._createdIndexes.add(index);
    this._rawObjectStore.rawIndexes.set(name, index);
    index.initialize(this.transaction);
    this.transaction._rollbackLog.push(() => {
      index.deleted = true;
      this.indexNames = new FakeDOMStringList_default(...indexNames);
      this._rawObjectStore.rawIndexes.delete(index.name);
    });
    return new FDBIndex_default(this, index);
  }
  // https://w3c.github.io/IndexedDB/#dom-idbobjectstore-index
  index(name) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    if (this._rawObjectStore.deleted || this.transaction._state === "finished") {
      throw new InvalidStateError();
    }
    const index = this._indexesCache.get(name);
    if (index !== void 0) {
      return index;
    }
    const rawIndex = this._rawObjectStore.rawIndexes.get(name);
    if (!this.indexNames.contains(name) || rawIndex === void 0) {
      throw new NotFoundError();
    }
    const index2 = new FDBIndex_default(this, rawIndex);
    this._indexesCache.set(name, index2);
    return index2;
  }
  deleteIndex(name) {
    if (arguments.length === 0) {
      throw new TypeError();
    }
    if (this.transaction.mode !== "versionchange") {
      throw new InvalidStateError();
    }
    confirmActiveTransaction2(this);
    const rawIndex = this._rawObjectStore.rawIndexes.get(name);
    if (rawIndex === void 0) {
      throw new NotFoundError();
    }
    this.transaction._rollbackLog.push(() => {
      rawIndex.deleted = false;
      this._rawObjectStore.rawIndexes.set(rawIndex.name, rawIndex);
      this.indexNames._push(rawIndex.name);
      this.indexNames._sort();
    });
    this.indexNames = new FakeDOMStringList_default(...Array.from(this.indexNames).filter((indexName) => {
      return indexName !== name;
    }));
    rawIndex.deleted = true;
    this.transaction._execRequestAsync({
      operation: () => {
        const rawIndex2 = this._rawObjectStore.rawIndexes.get(name);
        if (rawIndex === rawIndex2) {
          this._rawObjectStore.rawIndexes.delete(name);
        }
      },
      source: this
    });
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBObjectStore-count-IDBRequest-any-key
  count(key) {
    confirmActiveTransaction2(this);
    if (key === null) {
      key = void 0;
    }
    if (key !== void 0 && !(key instanceof FDBKeyRange_default)) {
      key = FDBKeyRange_default.only(valueToKey_default(key));
    }
    return this.transaction._execRequestAsync({
      operation: () => {
        return this._rawObjectStore.count(key);
      },
      source: this
    });
  }
  get [Symbol.toStringTag]() {
    return "IDBObjectStore";
  }
};
var FDBObjectStore_default = FDBObjectStore;

// ../node_modules/fake-indexeddb/build/esm/lib/FakeEvent.js
var Event2 = class {
  eventPath = [];
  NONE = 0;
  CAPTURING_PHASE = 1;
  AT_TARGET = 2;
  BUBBLING_PHASE = 3;
  // Flags
  propagationStopped = false;
  immediatePropagationStopped = false;
  canceled = false;
  initialized = true;
  dispatched = false;
  target = null;
  currentTarget = null;
  eventPhase = 0;
  defaultPrevented = false;
  isTrusted = false;
  timeStamp = Date.now();
  constructor(type, eventInitDict = {}) {
    this.type = type;
    this.bubbles = eventInitDict.bubbles !== void 0 ? eventInitDict.bubbles : false;
    this.cancelable = eventInitDict.cancelable !== void 0 ? eventInitDict.cancelable : false;
  }
  preventDefault() {
    if (this.cancelable) {
      this.canceled = true;
    }
  }
  stopPropagation() {
    this.propagationStopped = true;
  }
  stopImmediatePropagation() {
    this.propagationStopped = true;
    this.immediatePropagationStopped = true;
  }
};
var FakeEvent_default = Event2;

// ../node_modules/fake-indexeddb/build/esm/lib/scheduling.js
function getSetImmediateFromJsdom() {
  if (typeof navigator !== "undefined" && /jsdom/.test(navigator.userAgent)) {
    const outerRealmFunctionConstructor = Node.constructor;
    return new outerRealmFunctionConstructor("return setImmediate")();
  } else {
    return void 0;
  }
}
var schedulerPostTask = typeof scheduler !== "undefined" && ((fn) => scheduler.postTask(fn));
var doSetTimeout = (fn) => setTimeout(fn, 0);
var queueTask = (fn) => {
  const setImmediate = globalThis.setImmediate || getSetImmediateFromJsdom() || schedulerPostTask || doSetTimeout;
  setImmediate(fn);
};

// ../node_modules/fake-indexeddb/build/esm/FDBTransaction.js
var prioritizedListenerTypes = ["error", "abort", "complete"];
var FDBTransaction = class extends FakeEventTarget_default {
  _state = "active";
  _started = false;
  _rollbackLog = [];
  _objectStoresCache = /* @__PURE__ */ new Map();
  _openRequest = null;
  error = null;
  onabort = null;
  oncomplete = null;
  onerror = null;
  _prioritizedListeners = /* @__PURE__ */ new Map();
  _requests = [];
  _createdIndexes = /* @__PURE__ */ new Set();
  _createdObjectStores = /* @__PURE__ */ new Set();
  constructor(storeNames, mode, durability, db) {
    super();
    this._scope = new Set(storeNames);
    this.mode = mode;
    this.durability = durability;
    this.db = db;
    this.objectStoreNames = new FakeDOMStringList_default(...Array.from(this._scope).sort());
    for (const type of prioritizedListenerTypes) {
      this.addEventListener(type, () => {
        this._prioritizedListeners.get(type)?.();
      });
    }
  }
  // https://w3c.github.io/IndexedDB/#abort-transaction
  _abort(errName) {
    for (const f of this._rollbackLog.reverse()) {
      f();
    }
    if (errName !== null) {
      const e = new DOMException(void 0, errName);
      this.error = e;
    }
    for (const {
      request
    } of this._requests) {
      if (request.readyState !== "done") {
        request.readyState = "done";
        if (request.source) {
          queueTask(() => {
            request.result = void 0;
            request.error = new AbortError();
            const event = new FakeEvent_default("error", {
              bubbles: true,
              cancelable: true
            });
            event.eventPath = [this.db, this];
            try {
              request.dispatchEvent(event);
            } catch (_err) {
              if (this._state === "active") {
                this._abort("AbortError");
              }
            }
          });
        }
      }
    }
    queueTask(() => {
      const isUpgradeTransaction = this.mode === "versionchange";
      if (isUpgradeTransaction) {
        this.db._rawDatabase.connections = this.db._rawDatabase.connections.filter((connection) => !connection._rawDatabase.transactions.includes(this));
      }
      const event = new FakeEvent_default("abort", {
        bubbles: true,
        cancelable: false
      });
      event.eventPath = [this.db];
      this.dispatchEvent(event);
      if (isUpgradeTransaction) {
        const request = this._openRequest;
        request.transaction = null;
        request.result = void 0;
      }
    });
    this._markFinished();
  }
  abort() {
    if (this._state === "committing" || this._state === "finished") {
      throw new InvalidStateError();
    }
    this._state = "active";
    this._abort(null);
  }
  // http://w3c.github.io/IndexedDB/#dom-idbtransaction-objectstore
  objectStore(name) {
    if (this._state !== "active") {
      throw new InvalidStateError();
    }
    const objectStore = this._objectStoresCache.get(name);
    if (objectStore !== void 0) {
      return objectStore;
    }
    const rawObjectStore = this.db._rawDatabase.rawObjectStores.get(name);
    if (!this._scope.has(name) || rawObjectStore === void 0) {
      throw new NotFoundError();
    }
    const objectStore2 = new FDBObjectStore_default(this, rawObjectStore);
    this._objectStoresCache.set(name, objectStore2);
    return objectStore2;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-asynchronously-executing-a-request
  _execRequestAsync(obj) {
    const source = obj.source;
    const operation = obj.operation;
    let request = Object.hasOwn(obj, "request") ? obj.request : null;
    if (this._state !== "active") {
      throw new TransactionInactiveError();
    }
    if (!request) {
      if (!source) {
        request = new FDBRequest_default();
      } else {
        request = new FDBRequest_default();
        request.source = source;
        request.transaction = source.transaction;
      }
    }
    this._requests.push({
      operation,
      request
    });
    return request;
  }
  _start() {
    this._started = true;
    let operation;
    let request;
    while (this._requests.length > 0) {
      const r = this._requests.shift();
      if (r && r.request.readyState !== "done") {
        request = r.request;
        operation = r.operation;
        break;
      }
    }
    if (request && operation) {
      if (!request.source) {
        operation();
      } else {
        let defaultAction;
        let event;
        try {
          const result = operation();
          request.readyState = "done";
          request.result = result;
          request.error = void 0;
          if (this._state === "inactive") {
            this._state = "active";
          }
          event = new FakeEvent_default("success", {
            bubbles: false,
            cancelable: false
          });
        } catch (err) {
          request.readyState = "done";
          request.result = void 0;
          request.error = err;
          if (this._state === "inactive") {
            this._state = "active";
          }
          event = new FakeEvent_default("error", {
            bubbles: true,
            cancelable: true
          });
          defaultAction = this._abort.bind(this, err.name);
        }
        try {
          event.eventPath = [this.db, this];
          request.dispatchEvent(event);
        } catch (_err) {
          if (this._state === "active") {
            this._abort("AbortError");
            defaultAction = void 0;
          }
        }
        if (!event.canceled) {
          if (defaultAction) {
            defaultAction();
          }
        }
      }
      queueTask(this._start.bind(this));
      return;
    }
    if (this._state !== "finished") {
      this._markFinished();
      if (!this.error) {
        const event = new FakeEvent_default("complete");
        this.dispatchEvent(event);
      }
    }
  }
  _markFinished() {
    this._state = "finished";
    queueTask(() => {
      const {
        transactions
      } = this.db._rawDatabase;
      const idx = transactions.indexOf(this);
      if (idx !== -1) {
        transactions.splice(idx, 1);
      }
    });
  }
  commit() {
    if (this._state !== "active") {
      throw new InvalidStateError();
    }
    this._state = "committing";
  }
  get [Symbol.toStringTag]() {
    return "IDBTransaction";
  }
};
var FDBTransaction_default = FDBTransaction;

// ../node_modules/fake-indexeddb/build/esm/lib/KeyGenerator.js
var MAX_KEY = 9007199254740992;
var KeyGenerator = class {
  // This is kind of wrong. Should start at 1 and increment only after record is saved
  num = 0;
  next() {
    if (this.num >= MAX_KEY) {
      throw new ConstraintError();
    }
    this.num += 1;
    return this.num;
  }
  // https://w3c.github.io/IndexedDB/#possibly-update-the-key-generator
  setIfLarger(num) {
    const value = Math.floor(Math.min(num, MAX_KEY)) - 1;
    if (value >= this.num) {
      this.num = value + 1;
    }
  }
};
var KeyGenerator_default = KeyGenerator;

// ../node_modules/fake-indexeddb/build/esm/lib/ObjectStore.js
var ObjectStore = class {
  deleted = false;
  records = new RecordStore_default(true);
  rawIndexes = /* @__PURE__ */ new Map();
  constructor(rawDatabase, name, keyPath, autoIncrement) {
    this.rawDatabase = rawDatabase;
    this.keyGenerator = autoIncrement === true ? new KeyGenerator_default() : null;
    this.deleted = false;
    this.name = name;
    this.keyPath = keyPath;
    this.autoIncrement = autoIncrement;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-retrieving-a-value-from-an-object-store
  getKey(key) {
    const record = this.records.get(key);
    return record !== void 0 ? structuredClone(record.key) : void 0;
  }
  // http://w3c.github.io/IndexedDB/#retrieve-multiple-keys-from-an-object-store
  getAllKeys(range, count, direction) {
    if (count === void 0 || count === 0) {
      count = Infinity;
    }
    const records = [];
    for (const record of this.records.values(range, direction)) {
      records.push(structuredClone(record.key));
      if (records.length >= count) {
        break;
      }
    }
    return records;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-retrieving-a-value-from-an-object-store
  getValue(key) {
    const record = this.records.get(key);
    return record !== void 0 ? structuredClone(record.value) : void 0;
  }
  // http://w3c.github.io/IndexedDB/#retrieve-multiple-values-from-an-object-store
  getAllValues(range, count, direction) {
    if (count === void 0 || count === 0) {
      count = Infinity;
    }
    const records = [];
    for (const record of this.records.values(range, direction)) {
      records.push(structuredClone(record.value));
      if (records.length >= count) {
        break;
      }
    }
    return records;
  }
  // https://www.w3.org/TR/IndexedDB/#dom-idbobjectstore-getallrecords
  getAllRecords(range, count, direction) {
    if (count === void 0 || count === 0) {
      count = Infinity;
    }
    const records = [];
    for (const record of this.records.values(range, direction)) {
      records.push(new FDBRecord_default(structuredClone(record.key), structuredClone(record.key), structuredClone(record.value)));
      if (records.length >= count) {
        break;
      }
    }
    return records;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-storing-a-record-into-an-object-store
  storeRecord(newRecord, noOverwrite, rollbackLog) {
    if (this.keyPath !== null) {
      const key = extractKey_default(this.keyPath, newRecord.value).key;
      if (key !== void 0) {
        newRecord.key = valueToKey_default(key);
      }
    }
    const rollbackLogForThisOperation = [];
    if (this.keyGenerator !== null && newRecord.key === void 0) {
      let rolledBack2 = false;
      const keyGeneratorBefore = this.keyGenerator.num;
      const rollbackKeyGenerator = () => {
        if (rolledBack2) {
          return;
        }
        rolledBack2 = true;
        if (this.keyGenerator) {
          this.keyGenerator.num = keyGeneratorBefore;
        }
      };
      rollbackLogForThisOperation.push(rollbackKeyGenerator);
      if (rollbackLog) {
        rollbackLog.push(rollbackKeyGenerator);
      }
      newRecord.key = this.keyGenerator.next();
      if (this.keyPath !== null) {
        if (Array.isArray(this.keyPath)) {
          throw new Error("Cannot have an array key path in an object store with a key generator");
        }
        let remainingKeyPath = this.keyPath;
        let object = newRecord.value;
        let identifier;
        let i = 0;
        while (i >= 0) {
          if (typeof object !== "object") {
            throw new DataError();
          }
          i = remainingKeyPath.indexOf(".");
          if (i >= 0) {
            identifier = remainingKeyPath.slice(0, i);
            remainingKeyPath = remainingKeyPath.slice(i + 1);
            if (!Object.hasOwn(object, identifier)) {
              Object.defineProperty(object, identifier, {
                configurable: true,
                enumerable: true,
                writable: true,
                value: {}
              });
            }
            object = object[identifier];
          }
        }
        identifier = remainingKeyPath;
        Object.defineProperty(object, identifier, {
          configurable: true,
          enumerable: true,
          writable: true,
          value: newRecord.key
        });
      }
    } else if (this.keyGenerator !== null && typeof newRecord.key === "number") {
      this.keyGenerator.setIfLarger(newRecord.key);
    }
    const existingRecord = this.records.put(newRecord, noOverwrite);
    let rolledBack = false;
    const rollbackStoreRecord = () => {
      if (rolledBack) {
        return;
      }
      rolledBack = true;
      if (existingRecord) {
        this.storeRecord(existingRecord, false);
      } else {
        this.deleteRecord(newRecord.key);
      }
    };
    rollbackLogForThisOperation.push(rollbackStoreRecord);
    if (rollbackLog) {
      rollbackLog.push(rollbackStoreRecord);
    }
    if (existingRecord) {
      for (const rawIndex of this.rawIndexes.values()) {
        rawIndex.deleteRecord(existingRecord);
      }
    }
    try {
      for (const rawIndex of this.rawIndexes.values()) {
        if (rawIndex.initialized) {
          rawIndex.storeRecord(newRecord);
        }
      }
    } catch (err) {
      if (err.name === "ConstraintError") {
        for (const rollback of rollbackLogForThisOperation) {
          rollback();
        }
      }
      throw err;
    }
    return newRecord.key;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-deleting-records-from-an-object-store
  deleteRecord(key, rollbackLog) {
    const deletedRecords = this.records.delete(key);
    if (rollbackLog) {
      for (const record of deletedRecords) {
        rollbackLog.push(() => {
          this.storeRecord(record, true);
        });
      }
    }
    for (const rawIndex of this.rawIndexes.values()) {
      for (const record of deletedRecords) {
        rawIndex.deleteRecord(record);
      }
    }
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#dfn-steps-for-clearing-an-object-store
  clear(rollbackLog) {
    const deletedRecords = this.records.clear();
    if (rollbackLog) {
      for (const record of deletedRecords) {
        rollbackLog.push(() => {
          this.storeRecord(record, true);
        });
      }
    }
    for (const rawIndex of this.rawIndexes.values()) {
      rawIndex.records.clear();
    }
  }
  count(range) {
    if (range === void 0 || range.lower === void 0 && range.upper === void 0) {
      return this.records.size();
    }
    let count = 0;
    for (const record of this.records.values(range)) {
      count += 1;
    }
    return count;
  }
};
var ObjectStore_default = ObjectStore;

// ../node_modules/fake-indexeddb/build/esm/lib/closeConnection.js
var closeConnection = (connection, forced = false) => {
  connection._closePending = true;
  const transactionsComplete = connection._rawDatabase.transactions.every((transaction) => {
    return transaction._state === "finished";
  });
  if (transactionsComplete) {
    connection._closed = true;
    connection._rawDatabase.connections = connection._rawDatabase.connections.filter((otherConnection) => {
      return connection !== otherConnection;
    });
    if (forced) {
      const event = new FakeEvent_default("close", {
        bubbles: false,
        cancelable: false
      });
      event.eventPath = [];
      connection.dispatchEvent(event);
    }
  } else {
    queueTask(() => {
      closeConnection(connection, forced);
    });
  }
};
var closeConnection_default = closeConnection;

// ../node_modules/fake-indexeddb/build/esm/FDBDatabase.js
var confirmActiveVersionchangeTransaction = (database) => {
  let transaction;
  if (database._runningVersionchangeTransaction) {
    transaction = database._rawDatabase.transactions.findLast((tx) => {
      return tx.mode === "versionchange";
    });
  }
  if (!transaction) {
    throw new InvalidStateError();
  }
  if (transaction._state !== "active") {
    throw new TransactionInactiveError();
  }
  return transaction;
};
var FDBDatabase = class extends FakeEventTarget_default {
  _closePending = false;
  _closed = false;
  _runningVersionchangeTransaction = false;
  constructor(rawDatabase) {
    super();
    this._rawDatabase = rawDatabase;
    this._rawDatabase.connections.push(this);
    this.name = rawDatabase.name;
    this.version = rawDatabase.version;
    this.objectStoreNames = new FakeDOMStringList_default(...Array.from(rawDatabase.rawObjectStores.keys()).sort());
  }
  // http://w3c.github.io/IndexedDB/#dom-idbdatabase-createobjectstore
  createObjectStore(name, options = {}) {
    if (name === void 0) {
      throw new TypeError();
    }
    const transaction = confirmActiveVersionchangeTransaction(this);
    const keyPath = options !== null && options.keyPath !== void 0 ? options.keyPath : null;
    const autoIncrement = options !== null && options.autoIncrement !== void 0 ? options.autoIncrement : false;
    if (keyPath !== null) {
      validateKeyPath_default(keyPath);
    }
    if (this._rawDatabase.rawObjectStores.has(name)) {
      throw new ConstraintError();
    }
    if (autoIncrement && (keyPath === "" || Array.isArray(keyPath))) {
      throw new InvalidAccessError();
    }
    const objectStoreNames = [...this.objectStoreNames];
    const transactionObjectStoreNames = [...transaction.objectStoreNames];
    const rawObjectStore = new ObjectStore_default(this._rawDatabase, name, keyPath, autoIncrement);
    this.objectStoreNames._push(name);
    this.objectStoreNames._sort();
    transaction._scope.add(name);
    transaction._createdObjectStores.add(rawObjectStore);
    this._rawDatabase.rawObjectStores.set(name, rawObjectStore);
    transaction.objectStoreNames = new FakeDOMStringList_default(...this.objectStoreNames);
    transaction._rollbackLog.push(() => {
      rawObjectStore.deleted = true;
      this.objectStoreNames = new FakeDOMStringList_default(...objectStoreNames);
      transaction.objectStoreNames = new FakeDOMStringList_default(...transactionObjectStoreNames);
      transaction._scope.delete(rawObjectStore.name);
      this._rawDatabase.rawObjectStores.delete(rawObjectStore.name);
    });
    return transaction.objectStore(name);
  }
  // https://www.w3.org/TR/IndexedDB/#dom-idbdatabase-deleteobjectstore
  deleteObjectStore(name) {
    if (name === void 0) {
      throw new TypeError();
    }
    const transaction = confirmActiveVersionchangeTransaction(this);
    const store = this._rawDatabase.rawObjectStores.get(name);
    if (store === void 0) {
      throw new NotFoundError();
    }
    this.objectStoreNames = new FakeDOMStringList_default(...Array.from(this.objectStoreNames).filter((objectStoreName) => {
      return objectStoreName !== name;
    }));
    transaction.objectStoreNames = new FakeDOMStringList_default(...this.objectStoreNames);
    const objectStore = transaction._objectStoresCache.get(name);
    let prevIndexNames;
    if (objectStore) {
      prevIndexNames = [...objectStore.indexNames];
      objectStore.indexNames = new FakeDOMStringList_default();
    }
    transaction._rollbackLog.push(() => {
      store.deleted = false;
      this._rawDatabase.rawObjectStores.set(store.name, store);
      this.objectStoreNames._push(store.name);
      transaction.objectStoreNames._push(store.name);
      this.objectStoreNames._sort();
      if (objectStore && prevIndexNames) {
        objectStore.indexNames = new FakeDOMStringList_default(...prevIndexNames);
      }
    });
    store.deleted = true;
    this._rawDatabase.rawObjectStores.delete(name);
    transaction._objectStoresCache.delete(name);
  }
  transaction(storeNames, mode, options) {
    const scope = typeof storeNames === "object" && storeNames !== null && storeNames[Symbol.iterator] != null ? Array.from(storeNames, (storeName) => `${storeName}`) : [`${storeNames}`];
    mode = mode !== void 0 ? mode : "readonly";
    if (mode !== "readonly" && mode !== "readwrite" && mode !== "versionchange") {
      throw new TypeError("Invalid mode: " + mode);
    }
    const hasActiveVersionchange = this._rawDatabase.transactions.some((transaction) => {
      return transaction._state === "active" && transaction.mode === "versionchange" && transaction.db === this;
    });
    if (hasActiveVersionchange) {
      throw new InvalidStateError();
    }
    if (this._closePending) {
      throw new InvalidStateError();
    }
    for (const storeName of scope) {
      if (!this.objectStoreNames.contains(storeName)) {
        throw new NotFoundError("No objectStore named " + storeName + " in this database");
      }
    }
    if (scope.length === 0) {
      throw new InvalidAccessError();
    }
    if (mode !== "readonly" && mode !== "readwrite") {
      throw new TypeError("Invalid mode: " + mode);
    }
    const durability = options?.durability ?? "default";
    if (durability !== "default" && durability !== "strict" && durability !== "relaxed") {
      throw new TypeError(
        // based on Firefox's error message
        `'${durability}' (value of 'durability' member of IDBTransactionOptions) is not a valid value for enumeration IDBTransactionDurability`
      );
    }
    return this._createTransaction(scope, mode, durability);
  }
  // Used by `transaction()`, and by `FDBFactory` to create the upgrade transaction
  _createTransaction(storeNames, mode, durability) {
    const tx = new FDBTransaction_default(storeNames, mode, durability, this);
    this._rawDatabase.transactions.push(tx);
    this._rawDatabase.processTransactions();
    return tx;
  }
  close() {
    closeConnection_default(this);
  }
  get [Symbol.toStringTag]() {
    return "IDBDatabase";
  }
};
var FDBDatabase_default = FDBDatabase;

// ../node_modules/fake-indexeddb/build/esm/FDBOpenDBRequest.js
var FDBOpenDBRequest = class extends FDBRequest_default {
  onupgradeneeded = null;
  onblocked = null;
  get [Symbol.toStringTag]() {
    return "IDBOpenDBRequest";
  }
};
var FDBOpenDBRequest_default = FDBOpenDBRequest;

// ../node_modules/fake-indexeddb/build/esm/FDBVersionChangeEvent.js
var FDBVersionChangeEvent = class extends FakeEvent_default {
  constructor(type, parameters = {}) {
    super(type);
    this.newVersion = parameters.newVersion !== void 0 ? parameters.newVersion : null;
    this.oldVersion = parameters.oldVersion !== void 0 ? parameters.oldVersion : 0;
  }
  get [Symbol.toStringTag]() {
    return "IDBVersionChangeEvent";
  }
};
var FDBVersionChangeEvent_default = FDBVersionChangeEvent;

// ../node_modules/fake-indexeddb/build/esm/lib/intersection.js
function intersection(set1, set2) {
  if ("intersection" in set1) {
    return set1.intersection(set2);
  }
  return new Set([...set1].filter((item) => set2.has(item)));
}

// ../node_modules/fake-indexeddb/build/esm/lib/Database.js
var Database = class {
  transactions = [];
  rawObjectStores = /* @__PURE__ */ new Map();
  connections = [];
  constructor(name, version) {
    this.name = name;
    this.version = version;
    this.processTransactions = this.processTransactions.bind(this);
  }
  processTransactions() {
    queueTask(() => {
      const running = this.transactions.filter((transaction) => transaction._started && transaction._state !== "finished");
      const waiting = this.transactions.filter((transaction) => !transaction._started && transaction._state !== "finished");
      const next = waiting.find((transaction, i) => {
        const anyRunning = running.some((other) => !(transaction.mode === "readonly" && other.mode === "readonly") && intersection(other._scope, transaction._scope).size > 0);
        if (anyRunning) {
          return false;
        }
        const anyWaiting = waiting.slice(0, i).some((other) => intersection(other._scope, transaction._scope).size > 0);
        return !anyWaiting;
      });
      if (next) {
        next.addEventListener("complete", this.processTransactions);
        next.addEventListener("abort", this.processTransactions);
        next._start();
      }
    });
  }
};
var Database_default = Database;

// ../node_modules/fake-indexeddb/build/esm/lib/validateRequiredArguments.js
function validateRequiredArguments(numArguments, expectedNumArguments, methodName) {
  if (numArguments < expectedNumArguments) {
    throw new TypeError(`${methodName}: At least ${expectedNumArguments} ${expectedNumArguments === 1 ? "argument" : "arguments"} required, but only ${arguments.length} passed`);
  }
}

// ../node_modules/fake-indexeddb/build/esm/FDBFactory.js
var runTaskInConnectionQueue = (connectionQueues, name, task) => {
  const queue = connectionQueues.get(name) ?? Promise.resolve();
  connectionQueues.set(name, queue.then(task));
};
var waitForOthersClosedDelete = (databases, name, openDatabases, cb) => {
  const anyOpen = openDatabases.some((openDatabase2) => {
    return !openDatabase2._closed && !openDatabase2._closePending;
  });
  if (anyOpen) {
    queueTask(() => waitForOthersClosedDelete(databases, name, openDatabases, cb));
    return;
  }
  databases.delete(name);
  cb(null);
};
var deleteDatabase = (databases, connectionQueues, name, request, cb) => {
  const deleteDBTask = () => {
    return new Promise((resolve) => {
      const db = databases.get(name);
      const oldVersion = db !== void 0 ? db.version : 0;
      const onComplete = (err) => {
        try {
          if (err) {
            cb(err);
          } else {
            cb(null, oldVersion);
          }
        } finally {
          resolve();
        }
      };
      try {
        const db2 = databases.get(name);
        if (db2 === void 0) {
          onComplete(null);
          return;
        }
        const openConnections = db2.connections.filter((connection) => {
          return !connection._closed;
        });
        for (const openDatabase2 of openConnections) {
          if (!openDatabase2._closePending) {
            queueTask(() => {
              const event = new FDBVersionChangeEvent_default("versionchange", {
                newVersion: null,
                oldVersion: db2.version
              });
              openDatabase2.dispatchEvent(event);
            });
          }
        }
        queueTask(() => {
          const anyOpen = openConnections.some((openDatabase3) => {
            return !openDatabase3._closed && !openDatabase3._closePending;
          });
          if (anyOpen) {
            queueTask(() => {
              const event = new FDBVersionChangeEvent_default("blocked", {
                newVersion: null,
                oldVersion: db2.version
              });
              request.dispatchEvent(event);
            });
          }
          waitForOthersClosedDelete(databases, name, openConnections, onComplete);
        });
      } catch (err) {
        onComplete(err);
      }
    });
  };
  runTaskInConnectionQueue(connectionQueues, name, deleteDBTask);
};
var runVersionchangeTransaction = (connection, version, request, cb) => {
  connection._runningVersionchangeTransaction = true;
  const oldVersion = connection._oldVersion = connection.version;
  const openConnections = connection._rawDatabase.connections.filter((otherDatabase) => {
    return connection !== otherDatabase;
  });
  for (const openDatabase2 of openConnections) {
    if (!openDatabase2._closed && !openDatabase2._closePending) {
      queueTask(() => {
        const event = new FDBVersionChangeEvent_default("versionchange", {
          newVersion: version,
          oldVersion
        });
        openDatabase2.dispatchEvent(event);
      });
    }
  }
  queueTask(() => {
    const anyOpen = openConnections.some((openDatabase3) => {
      return !openDatabase3._closed && !openDatabase3._closePending;
    });
    if (anyOpen) {
      queueTask(() => {
        const event = new FDBVersionChangeEvent_default("blocked", {
          newVersion: version,
          oldVersion
        });
        request.dispatchEvent(event);
      });
    }
    const waitForOthersClosed = () => {
      const anyOpen2 = openConnections.some((openDatabase2) => {
        return !openDatabase2._closed && !openDatabase2._closePending;
      });
      if (anyOpen2) {
        queueTask(waitForOthersClosed);
        return;
      }
      connection._rawDatabase.version = version;
      connection.version = version;
      const transaction = connection._createTransaction(Array.from(connection.objectStoreNames), "versionchange", "default");
      transaction._openRequest = request;
      request.result = connection;
      request.readyState = "done";
      request.transaction = transaction;
      transaction._rollbackLog.push(() => {
        connection._rawDatabase.version = oldVersion;
        connection.version = oldVersion;
      });
      transaction._state = "active";
      const event = new FDBVersionChangeEvent_default("upgradeneeded", {
        newVersion: version,
        oldVersion
      });
      let didThrow = false;
      try {
        request.dispatchEvent(event);
      } catch (_err) {
        didThrow = true;
      }
      const concludeUpgrade = () => {
        if (transaction._state === "active") {
          transaction._state = "inactive";
          if (didThrow) {
            transaction._abort("AbortError");
          }
        }
      };
      if (didThrow) {
        concludeUpgrade();
      } else {
        queueTask(concludeUpgrade);
      }
      transaction._prioritizedListeners.set("error", () => {
        connection._runningVersionchangeTransaction = false;
        connection._oldVersion = void 0;
      });
      transaction._prioritizedListeners.set("abort", () => {
        connection._runningVersionchangeTransaction = false;
        connection._oldVersion = void 0;
        queueTask(() => {
          request.transaction = null;
          cb(new AbortError());
        });
      });
      transaction._prioritizedListeners.set("complete", () => {
        connection._runningVersionchangeTransaction = false;
        connection._oldVersion = void 0;
        queueTask(() => {
          request.transaction = null;
          if (connection._closePending) {
            cb(new AbortError());
          } else {
            cb(null);
          }
        });
      });
    };
    waitForOthersClosed();
  });
};
var openDatabase = (databases, connectionQueues, name, version, request, cb) => {
  const openDBTask = () => {
    return new Promise((resolve) => {
      const onComplete = (err) => {
        try {
          if (err) {
            cb(err);
          } else {
            cb(null, connection);
          }
        } finally {
          resolve();
        }
      };
      let db = databases.get(name);
      if (db === void 0) {
        db = new Database_default(name, 0);
        databases.set(name, db);
      }
      if (version === void 0) {
        version = db.version !== 0 ? db.version : 1;
      }
      if (db.version > version) {
        return onComplete(new VersionError());
      }
      const connection = new FDBDatabase_default(db);
      if (db.version < version) {
        runVersionchangeTransaction(connection, version, request, (err) => {
          onComplete(err);
        });
      } else {
        onComplete(null);
      }
    });
  };
  runTaskInConnectionQueue(connectionQueues, name, openDBTask);
};
var FDBFactory = class {
  _databases = /* @__PURE__ */ new Map();
  // https://w3c.github.io/IndexedDB/#connection-queue
  _connectionQueues = /* @__PURE__ */ new Map();
  // promise chain as lightweight FIFO task queue
  // https://w3c.github.io/IndexedDB/#dom-idbfactory-cmp
  cmp(first, second) {
    validateRequiredArguments(arguments.length, 2, "IDBFactory.cmp");
    return cmp_default(first, second);
  }
  // https://w3c.github.io/IndexedDB/#dom-idbfactory-deletedatabase
  deleteDatabase(name) {
    validateRequiredArguments(arguments.length, 1, "IDBFactory.deleteDatabase");
    const request = new FDBOpenDBRequest_default();
    request.source = null;
    queueTask(() => {
      deleteDatabase(this._databases, this._connectionQueues, name, request, (err, oldVersion) => {
        if (err) {
          request.error = new DOMException(err.message, err.name);
          request.readyState = "done";
          const event = new FakeEvent_default("error", {
            bubbles: true,
            cancelable: true
          });
          event.eventPath = [];
          request.dispatchEvent(event);
          return;
        }
        request.result = void 0;
        request.readyState = "done";
        const event2 = new FDBVersionChangeEvent_default("success", {
          newVersion: null,
          oldVersion
        });
        request.dispatchEvent(event2);
      });
    });
    return request;
  }
  // http://www.w3.org/TR/2015/REC-IndexedDB-20150108/#widl-IDBFactory-open-IDBOpenDBRequest-DOMString-name-unsigned-long-long-version
  open(name, version) {
    validateRequiredArguments(arguments.length, 1, "IDBFactory.open");
    if (arguments.length > 1 && version !== void 0) {
      version = enforceRange_default(version, "MAX_SAFE_INTEGER");
    }
    if (version === 0) {
      throw new TypeError("Database version cannot be 0");
    }
    const request = new FDBOpenDBRequest_default();
    request.source = null;
    queueTask(() => {
      openDatabase(this._databases, this._connectionQueues, name, version, request, (err, connection) => {
        if (err) {
          request.result = void 0;
          request.readyState = "done";
          request.error = new DOMException(err.message, err.name);
          const event = new FakeEvent_default("error", {
            bubbles: true,
            cancelable: true
          });
          event.eventPath = [];
          request.dispatchEvent(event);
          return;
        }
        request.result = connection;
        request.readyState = "done";
        const event2 = new FakeEvent_default("success");
        event2.eventPath = [];
        request.dispatchEvent(event2);
      });
    });
    return request;
  }
  // https://w3c.github.io/IndexedDB/#dom-idbfactory-databases
  databases() {
    return Promise.resolve(Array.from(this._databases.entries(), ([name, database]) => {
      const activeVersionChangeConnection = database.connections.find((connection) => connection._runningVersionchangeTransaction);
      const version = activeVersionChangeConnection ? activeVersionChangeConnection._oldVersion : database.version;
      return {
        name,
        version
      };
    }).filter(({
      version
    }) => {
      return version > 0;
    }));
  }
  get [Symbol.toStringTag]() {
    return "IDBFactory";
  }
};
var FDBFactory_default = FDBFactory;

// ../node_modules/fake-indexeddb/build/esm/fakeIndexedDB.js
var fakeIndexedDB = new FDBFactory_default();
var fakeIndexedDB_default = fakeIndexedDB;

// ../node_modules/fake-indexeddb/auto/index.mjs
var globalVar = typeof window !== "undefined" ? window : typeof WorkerGlobalScope !== "undefined" ? self : typeof global !== "undefined" ? global : Function("return this;")();
var createPropertyDescriptor = (value) => {
  return {
    value,
    enumerable: false,
    configurable: true,
    writable: true
  };
};
Object.defineProperties(globalVar, {
  indexedDB: createPropertyDescriptor(fakeIndexedDB_default),
  IDBCursor: createPropertyDescriptor(FDBCursor_default),
  IDBCursorWithValue: createPropertyDescriptor(FDBCursorWithValue_default),
  IDBDatabase: createPropertyDescriptor(FDBDatabase_default),
  IDBFactory: createPropertyDescriptor(FDBFactory_default),
  IDBIndex: createPropertyDescriptor(FDBIndex_default),
  IDBKeyRange: createPropertyDescriptor(FDBKeyRange_default),
  IDBObjectStore: createPropertyDescriptor(FDBObjectStore_default),
  IDBOpenDBRequest: createPropertyDescriptor(FDBOpenDBRequest_default),
  IDBRecord: createPropertyDescriptor(FDBRecord_default),
  IDBRequest: createPropertyDescriptor(FDBRequest_default),
  IDBTransaction: createPropertyDescriptor(FDBTransaction_default),
  IDBVersionChangeEvent: createPropertyDescriptor(FDBVersionChangeEvent_default)
});

// ../../../.cache/nym-split/nym/sdk/typescript/packages/mix-tunnel/src/node.ts
import { readFile } from "node:fs/promises";

// ../../../.cache/nym-split/generated/smolmix_wasm.js
var AcknowledgementsWasm = class _AcknowledgementsWasm {
  static __wrap(ptr) {
    const obj = Object.create(_AcknowledgementsWasm.prototype);
    obj.__wbg_ptr = ptr;
    AcknowledgementsWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      ack_wait_addition_ms: this.ack_wait_addition_ms,
      ack_wait_multiplier: this.ack_wait_multiplier,
      average_ack_delay_ms: this.average_ack_delay_ms
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    AcknowledgementsWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_acknowledgementswasm_free(ptr, 0);
  }
  /**
   * Value added to the expected round trip time of an acknowledgement packet before
   * it is assumed it was lost and retransmission of the data packet happens.
   * In an ideal network with 0 latency, this value would have been 0.
   * @returns {number}
   */
  get ack_wait_addition_ms() {
    const ret = wasm.__wbg_get_acknowledgementswasm_ack_wait_addition_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Value multiplied with the expected round trip time of an acknowledgement packet before
   * it is assumed it was lost and retransmission of the data packet happens.
   * In an ideal network with 0 latency, this value would have been 1.
   * @returns {number}
   */
  get ack_wait_multiplier() {
    const ret = wasm.__wbg_get_acknowledgementswasm_ack_wait_multiplier(this.__wbg_ptr);
    return ret;
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * sent acknowledgement is going to be delayed at any given mix node.
   * So for an ack going through three mix nodes, on average, it will take three times this value
   * until the packet reaches its destination.
   * @returns {number}
   */
  get average_ack_delay_ms() {
    const ret = wasm.__wbg_get_acknowledgementswasm_average_ack_delay_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Value added to the expected round trip time of an acknowledgement packet before
   * it is assumed it was lost and retransmission of the data packet happens.
   * In an ideal network with 0 latency, this value would have been 0.
   * @param {number} arg0
   */
  set ack_wait_addition_ms(arg0) {
    wasm.__wbg_set_acknowledgementswasm_ack_wait_addition_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Value multiplied with the expected round trip time of an acknowledgement packet before
   * it is assumed it was lost and retransmission of the data packet happens.
   * In an ideal network with 0 latency, this value would have been 1.
   * @param {number} arg0
   */
  set ack_wait_multiplier(arg0) {
    wasm.__wbg_set_acknowledgementswasm_ack_wait_multiplier(this.__wbg_ptr, arg0);
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * sent acknowledgement is going to be delayed at any given mix node.
   * So for an ack going through three mix nodes, on average, it will take three times this value
   * until the packet reaches its destination.
   * @param {number} arg0
   */
  set average_ack_delay_ms(arg0) {
    wasm.__wbg_set_acknowledgementswasm_average_ack_delay_ms(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) AcknowledgementsWasm.prototype[Symbol.dispose] = AcknowledgementsWasm.prototype.free;
var AnonymousSenderTag = class {
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    AnonymousSenderTagFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_anonymoussendertag_free(ptr, 0);
  }
};
if (Symbol.dispose) AnonymousSenderTag.prototype[Symbol.dispose] = AnonymousSenderTag.prototype.free;
var ClientStorage = class _ClientStorage {
  static __wrap(ptr) {
    const obj = Object.create(_ClientStorage.prototype);
    obj.__wbg_ptr = ptr;
    ClientStorageFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    ClientStorageFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_clientstorage_free(ptr, 0);
  }
  /**
   * @param {string} client_id
   * @param {string} passphrase
   */
  constructor(client_id, passphrase) {
    const ptr0 = passStringToWasm0(client_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(passphrase, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.clientstorage_new(ptr0, len0, ptr1, len1);
    return ret;
  }
  /**
   * @param {string} client_id
   * @param {string | null} [passphrase]
   * @returns {Promise<ClientStorage>}
   */
  static new_async(client_id, passphrase) {
    const ptr0 = passStringToWasm0(client_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    var ptr1 = isLikeNone(passphrase) ? 0 : passStringToWasm0(passphrase, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    var len1 = WASM_VECTOR_LEN;
    const ret = wasm.clientstorage_new_async(ptr0, len0, ptr1, len1);
    return ret;
  }
  /**
   * @param {string} client_id
   * @returns {Promise<any>}
   */
  static new_unencrypted(client_id) {
    const ptr0 = passStringToWasm0(client_id, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.clientstorage_new_unencrypted(ptr0, len0);
    return ret;
  }
};
if (Symbol.dispose) ClientStorage.prototype[Symbol.dispose] = ClientStorage.prototype.free;
var CoverTrafficWasm = class _CoverTrafficWasm {
  static __wrap(ptr) {
    const obj = Object.create(_CoverTrafficWasm.prototype);
    obj.__wbg_ptr = ptr;
    CoverTrafficWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      cover_traffic_primary_size_ratio: this.cover_traffic_primary_size_ratio,
      disable_loop_cover_traffic_stream: this.disable_loop_cover_traffic_stream,
      loop_cover_traffic_average_delay_ms: this.loop_cover_traffic_average_delay_ms
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    CoverTrafficWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_covertrafficwasm_free(ptr, 0);
  }
  /**
   * Specifies the ratio of `primary_packet_size` to `secondary_packet_size` used in cover traffic.
   * Only applicable if `secondary_packet_size` is enabled.
   * @returns {number}
   */
  get cover_traffic_primary_size_ratio() {
    const ret = wasm.__wbg_get_covertrafficwasm_cover_traffic_primary_size_ratio(this.__wbg_ptr);
    return ret;
  }
  /**
   * Controls whether the dedicated loop cover traffic stream should be enabled.
   * (and sending packets, on average, every [Self::loop_cover_traffic_average_delay])
   * @returns {boolean}
   */
  get disable_loop_cover_traffic_stream() {
    const ret = wasm.__wbg_get_covertrafficwasm_disable_loop_cover_traffic_stream(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * it is going to take for another loop cover traffic message to be sent.
   * @returns {number}
   */
  get loop_cover_traffic_average_delay_ms() {
    const ret = wasm.__wbg_get_covertrafficwasm_loop_cover_traffic_average_delay_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Specifies the ratio of `primary_packet_size` to `secondary_packet_size` used in cover traffic.
   * Only applicable if `secondary_packet_size` is enabled.
   * @param {number} arg0
   */
  set cover_traffic_primary_size_ratio(arg0) {
    wasm.__wbg_set_covertrafficwasm_cover_traffic_primary_size_ratio(this.__wbg_ptr, arg0);
  }
  /**
   * Controls whether the dedicated loop cover traffic stream should be enabled.
   * (and sending packets, on average, every [Self::loop_cover_traffic_average_delay])
   * @param {boolean} arg0
   */
  set disable_loop_cover_traffic_stream(arg0) {
    wasm.__wbg_set_covertrafficwasm_disable_loop_cover_traffic_stream(this.__wbg_ptr, arg0);
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * it is going to take for another loop cover traffic message to be sent.
   * @param {number} arg0
   */
  set loop_cover_traffic_average_delay_ms(arg0) {
    wasm.__wbg_set_covertrafficwasm_loop_cover_traffic_average_delay_ms(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) CoverTrafficWasm.prototype[Symbol.dispose] = CoverTrafficWasm.prototype.free;
var DebugWasm = class _DebugWasm {
  static __wrap(ptr) {
    const obj = Object.create(_DebugWasm.prototype);
    obj.__wbg_ptr = ptr;
    DebugWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      acknowledgements: this.acknowledgements,
      cover_traffic: this.cover_traffic,
      forget_me: this.forget_me,
      gateway_connection: this.gateway_connection,
      remember_me: this.remember_me,
      reply_surbs: this.reply_surbs,
      stats_reporting: this.stats_reporting,
      topology: this.topology,
      traffic: this.traffic
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    DebugWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_debugwasm_free(ptr, 0);
  }
  /**
   * Defines all configuration options related to acknowledgements, such as delays or wait timeouts.
   * @returns {AcknowledgementsWasm}
   */
  get acknowledgements() {
    const ret = wasm.__wbg_get_debugwasm_acknowledgements(this.__wbg_ptr);
    return AcknowledgementsWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related to cover traffic stream(s).
   * @returns {CoverTrafficWasm}
   */
  get cover_traffic() {
    const ret = wasm.__wbg_get_debugwasm_cover_traffic(this.__wbg_ptr);
    return CoverTrafficWasm.__wrap(ret);
  }
  /**
   * @returns {ForgetMeWasm}
   */
  get forget_me() {
    const ret = wasm.__wbg_get_debugwasm_forget_me(this.__wbg_ptr);
    return ForgetMeWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related to the gateway connection.
   * @returns {GatewayConnectionWasm}
   */
  get gateway_connection() {
    const ret = wasm.__wbg_get_debugwasm_gateway_connection(this.__wbg_ptr);
    return GatewayConnectionWasm.__wrap(ret);
  }
  /**
   * @returns {RememberMeWasm}
   */
  get remember_me() {
    const ret = wasm.__wbg_get_debugwasm_remember_me(this.__wbg_ptr);
    return RememberMeWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related to reply SURBs.
   * @returns {ReplySurbsWasm}
   */
  get reply_surbs() {
    const ret = wasm.__wbg_get_debugwasm_reply_surbs(this.__wbg_ptr);
    return ReplySurbsWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related to stats reporting.
   * @returns {StatsReportingWasm}
   */
  get stats_reporting() {
    const ret = wasm.__wbg_get_debugwasm_stats_reporting(this.__wbg_ptr);
    return StatsReportingWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related topology, such as refresh rates or timeouts.
   * @returns {TopologyWasm}
   */
  get topology() {
    const ret = wasm.__wbg_get_debugwasm_topology(this.__wbg_ptr);
    return TopologyWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related to traffic streams.
   * @returns {TrafficWasm}
   */
  get traffic() {
    const ret = wasm.__wbg_get_debugwasm_traffic(this.__wbg_ptr);
    return TrafficWasm.__wrap(ret);
  }
  /**
   * Defines all configuration options related to acknowledgements, such as delays or wait timeouts.
   * @param {AcknowledgementsWasm} arg0
   */
  set acknowledgements(arg0) {
    _assertClass(arg0, AcknowledgementsWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_acknowledgements(this.__wbg_ptr, ptr0);
  }
  /**
   * Defines all configuration options related to cover traffic stream(s).
   * @param {CoverTrafficWasm} arg0
   */
  set cover_traffic(arg0) {
    _assertClass(arg0, CoverTrafficWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_cover_traffic(this.__wbg_ptr, ptr0);
  }
  /**
   * @param {ForgetMeWasm} arg0
   */
  set forget_me(arg0) {
    _assertClass(arg0, ForgetMeWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_forget_me(this.__wbg_ptr, ptr0);
  }
  /**
   * Defines all configuration options related to the gateway connection.
   * @param {GatewayConnectionWasm} arg0
   */
  set gateway_connection(arg0) {
    _assertClass(arg0, GatewayConnectionWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_gateway_connection(this.__wbg_ptr, ptr0);
  }
  /**
   * @param {RememberMeWasm} arg0
   */
  set remember_me(arg0) {
    _assertClass(arg0, RememberMeWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_remember_me(this.__wbg_ptr, ptr0);
  }
  /**
   * Defines all configuration options related to reply SURBs.
   * @param {ReplySurbsWasm} arg0
   */
  set reply_surbs(arg0) {
    _assertClass(arg0, ReplySurbsWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_reply_surbs(this.__wbg_ptr, ptr0);
  }
  /**
   * Defines all configuration options related to stats reporting.
   * @param {StatsReportingWasm} arg0
   */
  set stats_reporting(arg0) {
    _assertClass(arg0, StatsReportingWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_stats_reporting(this.__wbg_ptr, ptr0);
  }
  /**
   * Defines all configuration options related topology, such as refresh rates or timeouts.
   * @param {TopologyWasm} arg0
   */
  set topology(arg0) {
    _assertClass(arg0, TopologyWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_topology(this.__wbg_ptr, ptr0);
  }
  /**
   * Defines all configuration options related to traffic streams.
   * @param {TrafficWasm} arg0
   */
  set traffic(arg0) {
    _assertClass(arg0, TrafficWasm);
    var ptr0 = arg0.__destroy_into_raw();
    wasm.__wbg_set_debugwasm_traffic(this.__wbg_ptr, ptr0);
  }
};
if (Symbol.dispose) DebugWasm.prototype[Symbol.dispose] = DebugWasm.prototype.free;
var ForgetMeWasm = class _ForgetMeWasm {
  static __wrap(ptr) {
    const obj = Object.create(_ForgetMeWasm.prototype);
    obj.__wbg_ptr = ptr;
    ForgetMeWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      client: this.client,
      stats: this.stats
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    ForgetMeWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_forgetmewasm_free(ptr, 0);
  }
  /**
   * @returns {boolean}
   */
  get client() {
    const ret = wasm.__wbg_get_forgetmewasm_client(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * @returns {boolean}
   */
  get stats() {
    const ret = wasm.__wbg_get_forgetmewasm_stats(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * @param {boolean} arg0
   */
  set client(arg0) {
    wasm.__wbg_set_forgetmewasm_client(this.__wbg_ptr, arg0);
  }
  /**
   * @param {boolean} arg0
   */
  set stats(arg0) {
    wasm.__wbg_set_forgetmewasm_stats(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) ForgetMeWasm.prototype[Symbol.dispose] = ForgetMeWasm.prototype.free;
var GatewayConnectionWasm = class _GatewayConnectionWasm {
  static __wrap(ptr) {
    const obj = Object.create(_GatewayConnectionWasm.prototype);
    obj.__wbg_ptr = ptr;
    GatewayConnectionWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      gateway_response_timeout_ms: this.gateway_response_timeout_ms
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    GatewayConnectionWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_gatewayconnectionwasm_free(ptr, 0);
  }
  /**
   * How long we're willing to wait for a response to a message sent to the gateway,
   * before giving up on it.
   * @returns {number}
   */
  get gateway_response_timeout_ms() {
    const ret = wasm.__wbg_get_gatewayconnectionwasm_gateway_response_timeout_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * How long we're willing to wait for a response to a message sent to the gateway,
   * before giving up on it.
   * @param {number} arg0
   */
  set gateway_response_timeout_ms(arg0) {
    wasm.__wbg_set_gatewayconnectionwasm_gateway_response_timeout_ms(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) GatewayConnectionWasm.prototype[Symbol.dispose] = GatewayConnectionWasm.prototype.free;
var RememberMeWasm = class _RememberMeWasm {
  static __wrap(ptr) {
    const obj = Object.create(_RememberMeWasm.prototype);
    obj.__wbg_ptr = ptr;
    RememberMeWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      stats: this.stats
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    RememberMeWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_remembermewasm_free(ptr, 0);
  }
  /**
   * @returns {boolean}
   */
  get stats() {
    const ret = wasm.__wbg_get_remembermewasm_stats(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * @param {boolean} arg0
   */
  set stats(arg0) {
    wasm.__wbg_set_remembermewasm_stats(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) RememberMeWasm.prototype[Symbol.dispose] = RememberMeWasm.prototype.free;
var ReplySurbsWasm = class _ReplySurbsWasm {
  static __wrap(ptr) {
    const obj = Object.create(_ReplySurbsWasm.prototype);
    obj.__wbg_ptr = ptr;
    ReplySurbsWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      maximum_allowed_reply_surb_request_size: this.maximum_allowed_reply_surb_request_size,
      maximum_reply_key_age_ms: this.maximum_reply_key_age_ms,
      maximum_reply_surb_drop_waiting_period_ms: this.maximum_reply_surb_drop_waiting_period_ms,
      maximum_reply_surb_request_size: this.maximum_reply_surb_request_size,
      maximum_reply_surb_rerequest_waiting_period_ms: this.maximum_reply_surb_rerequest_waiting_period_ms,
      maximum_reply_surb_storage_threshold: this.maximum_reply_surb_storage_threshold,
      maximum_reply_surbs_rerequests: this.maximum_reply_surbs_rerequests,
      minimum_reply_surb_request_size: this.minimum_reply_surb_request_size,
      minimum_reply_surb_storage_threshold: this.minimum_reply_surb_storage_threshold,
      minimum_reply_surb_threshold_buffer: this.minimum_reply_surb_threshold_buffer,
      surb_mix_hops: this.surb_mix_hops
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    ReplySurbsWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_replysurbswasm_free(ptr, 0);
  }
  /**
   * Defines the maximum number of reply surbs a remote party is allowed to request from this client at once.
   * @returns {number}
   */
  get maximum_allowed_reply_surb_request_size() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_allowed_reply_surb_request_size(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines maximum amount of time given reply key is going to be valid for.
   * This is going to be superseded by key rotation once implemented.
   * @returns {number}
   */
  get maximum_reply_key_age_ms() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_reply_key_age_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines maximum amount of time the client is going to wait for reply surbs before
   * deciding it's never going to get them and would drop all pending messages
   * @returns {number}
   */
  get maximum_reply_surb_drop_waiting_period_ms() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_reply_surb_drop_waiting_period_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines the maximum number of reply surbs the client would request.
   * @returns {number}
   */
  get maximum_reply_surb_request_size() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_reply_surb_request_size(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines maximum amount of time the client is going to wait for reply surbs before explicitly asking
   * for more even though in theory they wouldn't need to.
   * @returns {number}
   */
  get maximum_reply_surb_rerequest_waiting_period_ms() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_reply_surb_rerequest_waiting_period_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines the maximum number of reply surbs the client wants to keep in its storage at any times.
   * @returns {number}
   */
  get maximum_reply_surb_storage_threshold() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_reply_surb_storage_threshold(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines maximum number of times the client is going to re-request reply surbs
   * for clearing pending messages before giving up after making no progress.
   * @returns {number}
   */
  get maximum_reply_surbs_rerequests() {
    const ret = wasm.__wbg_get_replysurbswasm_maximum_reply_surbs_rerequests(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines the minimum number of reply surbs the client would request.
   * @returns {number}
   */
  get minimum_reply_surb_request_size() {
    const ret = wasm.__wbg_get_replysurbswasm_minimum_reply_surb_request_size(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines the minimum number of reply surbs the client wants to keep in its storage at all times.
   * It can only allow to go below that value if its to request additional reply surbs.
   * @returns {number}
   */
  get minimum_reply_surb_storage_threshold() {
    const ret = wasm.__wbg_get_replysurbswasm_minimum_reply_surb_storage_threshold(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines the soft threshold ontop of the minimum reply surb storage threshold for when the client
   * should proactively request additional reply surbs.
   * @returns {number}
   */
  get minimum_reply_surb_threshold_buffer() {
    const ret = wasm.__wbg_get_replysurbswasm_minimum_reply_surb_threshold_buffer(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines how many mix nodes the reply surb should go through.
   * If not set, the default value is going to be used.
   * @returns {number | undefined}
   */
  get surb_mix_hops() {
    const ret = wasm.__wbg_get_replysurbswasm_surb_mix_hops(this.__wbg_ptr);
    return ret === 16777215 ? void 0 : ret;
  }
  /**
   * Defines the maximum number of reply surbs a remote party is allowed to request from this client at once.
   * @param {number} arg0
   */
  set maximum_allowed_reply_surb_request_size(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_allowed_reply_surb_request_size(this.__wbg_ptr, arg0);
  }
  /**
   * Defines maximum amount of time given reply key is going to be valid for.
   * This is going to be superseded by key rotation once implemented.
   * @param {number} arg0
   */
  set maximum_reply_key_age_ms(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_reply_key_age_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Defines maximum amount of time the client is going to wait for reply surbs before
   * deciding it's never going to get them and would drop all pending messages
   * @param {number} arg0
   */
  set maximum_reply_surb_drop_waiting_period_ms(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_reply_surb_drop_waiting_period_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Defines the maximum number of reply surbs the client would request.
   * @param {number} arg0
   */
  set maximum_reply_surb_request_size(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_reply_surb_request_size(this.__wbg_ptr, arg0);
  }
  /**
   * Defines maximum amount of time the client is going to wait for reply surbs before explicitly asking
   * for more even though in theory they wouldn't need to.
   * @param {number} arg0
   */
  set maximum_reply_surb_rerequest_waiting_period_ms(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_reply_surb_rerequest_waiting_period_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Defines the maximum number of reply surbs the client wants to keep in its storage at any times.
   * @param {number} arg0
   */
  set maximum_reply_surb_storage_threshold(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_reply_surb_storage_threshold(this.__wbg_ptr, arg0);
  }
  /**
   * Defines maximum number of times the client is going to re-request reply surbs
   * for clearing pending messages before giving up after making no progress.
   * @param {number} arg0
   */
  set maximum_reply_surbs_rerequests(arg0) {
    wasm.__wbg_set_replysurbswasm_maximum_reply_surbs_rerequests(this.__wbg_ptr, arg0);
  }
  /**
   * Defines the minimum number of reply surbs the client would request.
   * @param {number} arg0
   */
  set minimum_reply_surb_request_size(arg0) {
    wasm.__wbg_set_replysurbswasm_minimum_reply_surb_request_size(this.__wbg_ptr, arg0);
  }
  /**
   * Defines the minimum number of reply surbs the client wants to keep in its storage at all times.
   * It can only allow to go below that value if its to request additional reply surbs.
   * @param {number} arg0
   */
  set minimum_reply_surb_storage_threshold(arg0) {
    wasm.__wbg_set_replysurbswasm_minimum_reply_surb_storage_threshold(this.__wbg_ptr, arg0);
  }
  /**
   * Defines the soft threshold ontop of the minimum reply surb storage threshold for when the client
   * should proactively request additional reply surbs.
   * @param {number} arg0
   */
  set minimum_reply_surb_threshold_buffer(arg0) {
    wasm.__wbg_set_replysurbswasm_minimum_reply_surb_threshold_buffer(this.__wbg_ptr, arg0);
  }
  /**
   * Defines how many mix nodes the reply surb should go through.
   * If not set, the default value is going to be used.
   * @param {number | null} [arg0]
   */
  set surb_mix_hops(arg0) {
    wasm.__wbg_set_replysurbswasm_surb_mix_hops(this.__wbg_ptr, isLikeNone(arg0) ? 16777215 : arg0);
  }
};
if (Symbol.dispose) ReplySurbsWasm.prototype[Symbol.dispose] = ReplySurbsWasm.prototype.free;
var StatsReportingWasm = class _StatsReportingWasm {
  static __wrap(ptr) {
    const obj = Object.create(_StatsReportingWasm.prototype);
    obj.__wbg_ptr = ptr;
    StatsReportingWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      enabled: this.enabled,
      provider_address: this.provider_address,
      reporting_interval_ms: this.reporting_interval_ms
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    StatsReportingWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_statsreportingwasm_free(ptr, 0);
  }
  /**
   * Is stats reporting enabled
   * @returns {boolean}
   */
  get enabled() {
    const ret = wasm.__wbg_get_statsreportingwasm_enabled(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Address of the stats collector. If this is none, no reporting will happen, regardless of `enabled`
   * @returns {string | undefined}
   */
  get provider_address() {
    const ret = wasm.__wbg_get_statsreportingwasm_provider_address(this.__wbg_ptr);
    let v1;
    if (ret[0] !== 0) {
      v1 = getStringFromWasm0(ret[0], ret[1]).slice();
      wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    }
    return v1;
  }
  /**
   * With what frequence will statistics be sent
   * @returns {number}
   */
  get reporting_interval_ms() {
    const ret = wasm.__wbg_get_statsreportingwasm_reporting_interval_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Is stats reporting enabled
   * @param {boolean} arg0
   */
  set enabled(arg0) {
    wasm.__wbg_set_statsreportingwasm_enabled(this.__wbg_ptr, arg0);
  }
  /**
   * Address of the stats collector. If this is none, no reporting will happen, regardless of `enabled`
   * @param {string | null} [arg0]
   */
  set provider_address(arg0) {
    var ptr0 = isLikeNone(arg0) ? 0 : passStringToWasm0(arg0, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    var len0 = WASM_VECTOR_LEN;
    wasm.__wbg_set_statsreportingwasm_provider_address(this.__wbg_ptr, ptr0, len0);
  }
  /**
   * With what frequence will statistics be sent
   * @param {number} arg0
   */
  set reporting_interval_ms(arg0) {
    wasm.__wbg_set_statsreportingwasm_reporting_interval_ms(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) StatsReportingWasm.prototype[Symbol.dispose] = StatsReportingWasm.prototype.free;
var TopologyWasm = class _TopologyWasm {
  static __wrap(ptr) {
    const obj = Object.create(_TopologyWasm.prototype);
    obj.__wbg_ptr = ptr;
    TopologyWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      disable_refreshing: this.disable_refreshing,
      ignore_egress_epoch_role: this.ignore_egress_epoch_role,
      ignore_ingress_epoch_role: this.ignore_ingress_epoch_role,
      max_startup_gateway_waiting_period_ms: this.max_startup_gateway_waiting_period_ms,
      max_startup_network_waiting_period_ms: this.max_startup_network_waiting_period_ms,
      minimum_gateway_performance: this.minimum_gateway_performance,
      minimum_mixnode_performance: this.minimum_mixnode_performance,
      topology_refresh_rate_ms: this.topology_refresh_rate_ms,
      topology_resolution_timeout_ms: this.topology_resolution_timeout_ms,
      use_extended_topology: this.use_extended_topology
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    TopologyWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_topologywasm_free(ptr, 0);
  }
  /**
   * Specifies whether the client should not refresh the network topology after obtaining
   * the first valid instance.
   * Supersedes `topology_refresh_rate_ms`.
   * @returns {boolean}
   */
  get disable_refreshing() {
    const ret = wasm.__wbg_get_topologywasm_disable_refreshing(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Specifies whether this client should ignore the current epoch role of the target egress node
   * when constructing the final hop packets.
   * @returns {boolean}
   */
  get ignore_egress_epoch_role() {
    const ret = wasm.__wbg_get_topologywasm_ignore_egress_epoch_role(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Specifies whether this client should ignore the current epoch role of the ingress node
   * when attempting to establish new connection
   * @returns {boolean}
   */
  get ignore_ingress_epoch_role() {
    const ret = wasm.__wbg_get_topologywasm_ignore_ingress_epoch_role(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Defines how long the client is going to wait on startup for its gateway to come online,
   * before abandoning the procedure.
   * @returns {number}
   */
  get max_startup_gateway_waiting_period_ms() {
    const ret = wasm.__wbg_get_topologywasm_max_startup_gateway_waiting_period_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Defines how long the client is going to wait on startup for minimal topology to become online,
   * before abandoning the procedure.
   * @returns {number}
   */
  get max_startup_network_waiting_period_ms() {
    const ret = wasm.__wbg_get_topologywasm_max_startup_network_waiting_period_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Specifies a minimum performance of a gateway that is used on route construction.
   * This setting is only applicable when `NymApi` topology is used.
   * @returns {number}
   */
  get minimum_gateway_performance() {
    const ret = wasm.__wbg_get_topologywasm_minimum_gateway_performance(this.__wbg_ptr);
    return ret;
  }
  /**
   * Specifies a minimum performance of a mixnode that is used on route construction.
   * This setting is only applicable when `NymApi` topology is used.
   * @returns {number}
   */
  get minimum_mixnode_performance() {
    const ret = wasm.__wbg_get_topologywasm_minimum_mixnode_performance(this.__wbg_ptr);
    return ret;
  }
  /**
   * The uniform delay every which clients are querying the directory server
   * to try to obtain a compatible network topology to send sphinx packets through.
   * @returns {number}
   */
  get topology_refresh_rate_ms() {
    const ret = wasm.__wbg_get_topologywasm_topology_refresh_rate_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * During topology refresh, test packets are sent through every single possible network
   * path. This timeout determines waiting period until it is decided that the packet
   * did not reach its destination.
   * @returns {number}
   */
  get topology_resolution_timeout_ms() {
    const ret = wasm.__wbg_get_topologywasm_topology_resolution_timeout_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Specifies whether this client should attempt to retrieve all available network nodes
   * as opposed to just active mixnodes/gateways.
   * @returns {boolean}
   */
  get use_extended_topology() {
    const ret = wasm.__wbg_get_topologywasm_use_extended_topology(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Specifies whether the client should not refresh the network topology after obtaining
   * the first valid instance.
   * Supersedes `topology_refresh_rate_ms`.
   * @param {boolean} arg0
   */
  set disable_refreshing(arg0) {
    wasm.__wbg_set_topologywasm_disable_refreshing(this.__wbg_ptr, arg0);
  }
  /**
   * Specifies whether this client should ignore the current epoch role of the target egress node
   * when constructing the final hop packets.
   * @param {boolean} arg0
   */
  set ignore_egress_epoch_role(arg0) {
    wasm.__wbg_set_topologywasm_ignore_egress_epoch_role(this.__wbg_ptr, arg0);
  }
  /**
   * Specifies whether this client should ignore the current epoch role of the ingress node
   * when attempting to establish new connection
   * @param {boolean} arg0
   */
  set ignore_ingress_epoch_role(arg0) {
    wasm.__wbg_set_topologywasm_ignore_ingress_epoch_role(this.__wbg_ptr, arg0);
  }
  /**
   * Defines how long the client is going to wait on startup for its gateway to come online,
   * before abandoning the procedure.
   * @param {number} arg0
   */
  set max_startup_gateway_waiting_period_ms(arg0) {
    wasm.__wbg_set_topologywasm_max_startup_gateway_waiting_period_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Defines how long the client is going to wait on startup for minimal topology to become online,
   * before abandoning the procedure.
   * @param {number} arg0
   */
  set max_startup_network_waiting_period_ms(arg0) {
    wasm.__wbg_set_topologywasm_max_startup_network_waiting_period_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Specifies a minimum performance of a gateway that is used on route construction.
   * This setting is only applicable when `NymApi` topology is used.
   * @param {number} arg0
   */
  set minimum_gateway_performance(arg0) {
    wasm.__wbg_set_topologywasm_minimum_gateway_performance(this.__wbg_ptr, arg0);
  }
  /**
   * Specifies a minimum performance of a mixnode that is used on route construction.
   * This setting is only applicable when `NymApi` topology is used.
   * @param {number} arg0
   */
  set minimum_mixnode_performance(arg0) {
    wasm.__wbg_set_topologywasm_minimum_mixnode_performance(this.__wbg_ptr, arg0);
  }
  /**
   * The uniform delay every which clients are querying the directory server
   * to try to obtain a compatible network topology to send sphinx packets through.
   * @param {number} arg0
   */
  set topology_refresh_rate_ms(arg0) {
    wasm.__wbg_set_topologywasm_topology_refresh_rate_ms(this.__wbg_ptr, arg0);
  }
  /**
   * During topology refresh, test packets are sent through every single possible network
   * path. This timeout determines waiting period until it is decided that the packet
   * did not reach its destination.
   * @param {number} arg0
   */
  set topology_resolution_timeout_ms(arg0) {
    wasm.__wbg_set_topologywasm_topology_resolution_timeout_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Specifies whether this client should attempt to retrieve all available network nodes
   * as opposed to just active mixnodes/gateways.
   * @param {boolean} arg0
   */
  set use_extended_topology(arg0) {
    wasm.__wbg_set_topologywasm_use_extended_topology(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) TopologyWasm.prototype[Symbol.dispose] = TopologyWasm.prototype.free;
var TrafficWasm = class _TrafficWasm {
  static __wrap(ptr) {
    const obj = Object.create(_TrafficWasm.prototype);
    obj.__wbg_ptr = ptr;
    TrafficWasmFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  toJSON() {
    return {
      average_packet_delay_ms: this.average_packet_delay_ms,
      deterministic_route_selection: this.deterministic_route_selection,
      disable_main_poisson_packet_distribution: this.disable_main_poisson_packet_distribution,
      disable_mix_hops: this.disable_mix_hops,
      maximum_number_of_retransmissions: this.maximum_number_of_retransmissions,
      message_sending_average_delay_ms: this.message_sending_average_delay_ms,
      use_extended_packet_size: this.use_extended_packet_size,
      use_legacy_sphinx_format: this.use_legacy_sphinx_format
    };
  }
  toString() {
    return JSON.stringify(this);
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    TrafficWasmFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_trafficwasm_free(ptr, 0);
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * sent packet is going to be delayed at any given mix node.
   * So for a packet going through three mix nodes, on average, it will take three times this value
   * until the packet reaches its destination.
   * @returns {number}
   */
  get average_packet_delay_ms() {
    const ret = wasm.__wbg_get_trafficwasm_average_packet_delay_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Specify whether route selection should be determined by the packet header.
   * @returns {boolean}
   */
  get deterministic_route_selection() {
    const ret = wasm.__wbg_get_trafficwasm_deterministic_route_selection(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Controls whether the main packet stream constantly produces packets according to the predefined
   * poisson distribution.
   * @returns {boolean}
   */
  get disable_main_poisson_packet_distribution() {
    const ret = wasm.__wbg_get_trafficwasm_disable_main_poisson_packet_distribution(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Indicates whether to mix hops or not. If mix hops are enabled, traffic
   * will be routed as usual, to the entry gateway, through three mix nodes, egressing
   * through the exit gateway. If mix hops are disabled, traffic will be routed directly
   * from the entry gateway to the exit gateway, bypassing the mix nodes.
   *
   * This overrides the `use_legacy_sphinx_format` setting as reduced/disabeld mix hops
   * requires use of the updated SURB packet format.
   * @returns {boolean}
   */
  get disable_mix_hops() {
    const ret = wasm.__wbg_get_trafficwasm_disable_mix_hops(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Specify how many times particular packet can be retransmitted
   * None - no limit
   * @returns {number | undefined}
   */
  get maximum_number_of_retransmissions() {
    const ret = wasm.__wbg_get_trafficwasm_maximum_number_of_retransmissions(this.__wbg_ptr);
    return ret === Number.MAX_SAFE_INTEGER ? void 0 : ret;
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * it is going to take another 'real traffic stream' message to be sent.
   * If no real packets are available and cover traffic is enabled,
   * a loop cover message is sent instead in order to preserve the rate.
   * @returns {number}
   */
  get message_sending_average_delay_ms() {
    const ret = wasm.__wbg_get_trafficwasm_message_sending_average_delay_ms(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * Controls whether the sent sphinx packet use the NON-DEFAULT bigger size.
   * @returns {boolean}
   */
  get use_extended_packet_size() {
    const ret = wasm.__wbg_get_trafficwasm_use_extended_packet_size(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * Specify whether any constructed sphinx packets should use the legacy format,
   * where the payload keys are explicitly attached rather than using the seeds
   * this affects any forward packets, acks and reply surbs
   * this flag should remain disabled until sufficient number of nodes on the network has upgraded
   * and support updated format.
   * in the case of reply surbs, the recipient must also understand the new encoding
   * @returns {boolean}
   */
  get use_legacy_sphinx_format() {
    const ret = wasm.__wbg_get_trafficwasm_use_legacy_sphinx_format(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * sent packet is going to be delayed at any given mix node.
   * So for a packet going through three mix nodes, on average, it will take three times this value
   * until the packet reaches its destination.
   * @param {number} arg0
   */
  set average_packet_delay_ms(arg0) {
    wasm.__wbg_set_trafficwasm_average_packet_delay_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Specify whether route selection should be determined by the packet header.
   * @param {boolean} arg0
   */
  set deterministic_route_selection(arg0) {
    wasm.__wbg_set_trafficwasm_deterministic_route_selection(this.__wbg_ptr, arg0);
  }
  /**
   * Controls whether the main packet stream constantly produces packets according to the predefined
   * poisson distribution.
   * @param {boolean} arg0
   */
  set disable_main_poisson_packet_distribution(arg0) {
    wasm.__wbg_set_trafficwasm_disable_main_poisson_packet_distribution(this.__wbg_ptr, arg0);
  }
  /**
   * Indicates whether to mix hops or not. If mix hops are enabled, traffic
   * will be routed as usual, to the entry gateway, through three mix nodes, egressing
   * through the exit gateway. If mix hops are disabled, traffic will be routed directly
   * from the entry gateway to the exit gateway, bypassing the mix nodes.
   *
   * This overrides the `use_legacy_sphinx_format` setting as reduced/disabeld mix hops
   * requires use of the updated SURB packet format.
   * @param {boolean} arg0
   */
  set disable_mix_hops(arg0) {
    wasm.__wbg_set_trafficwasm_disable_mix_hops(this.__wbg_ptr, arg0);
  }
  /**
   * Specify how many times particular packet can be retransmitted
   * None - no limit
   * @param {number | null} [arg0]
   */
  set maximum_number_of_retransmissions(arg0) {
    wasm.__wbg_set_trafficwasm_maximum_number_of_retransmissions(this.__wbg_ptr, isLikeNone(arg0) ? Number.MAX_SAFE_INTEGER : arg0 >>> 0);
  }
  /**
   * The parameter of Poisson distribution determining how long, on average,
   * it is going to take another 'real traffic stream' message to be sent.
   * If no real packets are available and cover traffic is enabled,
   * a loop cover message is sent instead in order to preserve the rate.
   * @param {number} arg0
   */
  set message_sending_average_delay_ms(arg0) {
    wasm.__wbg_set_trafficwasm_message_sending_average_delay_ms(this.__wbg_ptr, arg0);
  }
  /**
   * Controls whether the sent sphinx packet use the NON-DEFAULT bigger size.
   * @param {boolean} arg0
   */
  set use_extended_packet_size(arg0) {
    wasm.__wbg_set_trafficwasm_use_extended_packet_size(this.__wbg_ptr, arg0);
  }
  /**
   * Specify whether any constructed sphinx packets should use the legacy format,
   * where the payload keys are explicitly attached rather than using the seeds
   * this affects any forward packets, acks and reply surbs
   * this flag should remain disabled until sufficient number of nodes on the network has upgraded
   * and support updated format.
   * in the case of reply surbs, the recipient must also understand the new encoding
   * @param {boolean} arg0
   */
  set use_legacy_sphinx_format(arg0) {
    wasm.__wbg_set_trafficwasm_use_legacy_sphinx_format(this.__wbg_ptr, arg0);
  }
};
if (Symbol.dispose) TrafficWasm.prototype[Symbol.dispose] = TrafficWasm.prototype.free;
function disconnectMixTunnel() {
  const ret = wasm.disconnectMixTunnel();
  return ret;
}
function getTunnelState() {
  const ret = wasm.getTunnelState();
  return ret;
}
function main() {
  wasm.main();
}
function mixDNS(hostname) {
  const ptr0 = passStringToWasm0(hostname, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
  const len0 = WASM_VECTOR_LEN;
  const ret = wasm.mixDNS(ptr0, len0);
  return ret;
}
function mixFetch(url, init) {
  const ptr0 = passStringToWasm0(url, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
  const len0 = WASM_VECTOR_LEN;
  const ret = wasm.mixFetch(ptr0, len0, init);
  return ret;
}
function mixWebSocket(url, protocols, on_event) {
  const ptr0 = passStringToWasm0(url, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
  const len0 = WASM_VECTOR_LEN;
  const ret = wasm.mixWebSocket(ptr0, len0, protocols, on_event);
  return ret;
}
function setDebugLogging(enabled) {
  wasm.setDebugLogging(enabled);
}
function setupMixTunnel(opts) {
  const ret = wasm.setupMixTunnel(opts);
  return ret;
}
function wsClose(handle_id, code, reason) {
  const ptr0 = passStringToWasm0(reason, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
  const len0 = WASM_VECTOR_LEN;
  const ret = wasm.wsClose(handle_id, code, ptr0, len0);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wsSend(handle_id, data) {
  const ret = wasm.wsSend(handle_id, data);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function __wbg_get_imports() {
  const import0 = {
    __proto__: null,
    __wbg_Error_ef53bc310eb298a0: function(arg0, arg1) {
      const ret = Error(getStringFromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_Number_6b506e6536831eaa: function(arg0) {
      const ret = Number(arg0);
      return ret;
    },
    __wbg_String_8564e559799eccda: function(arg0, arg1) {
      const ret = String(arg1);
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_String_b51de6b05a10845b: function(arg0, arg1) {
      const ret = String(arg1);
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_Window_70131fc0c91e4b3c: function(arg0) {
      const ret = arg0.Window;
      return ret;
    },
    __wbg_WorkerGlobalScope_601c48015b8cc78e: function(arg0) {
      const ret = arg0.WorkerGlobalScope;
      return ret;
    },
    __wbg___wbindgen_bigint_get_as_i64_38130e98eecd467d: function(arg0, arg1) {
      const v = arg1;
      const ret = typeof v === "bigint" ? v : void 0;
      getDataViewMemory0().setBigInt64(arg0 + 8 * 1, isLikeNone(ret) ? BigInt(0) : ret, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
    },
    __wbg___wbindgen_boolean_get_1a45e2c38d4d41b9: function(arg0) {
      const v = arg0;
      const ret = typeof v === "boolean" ? v : void 0;
      return isLikeNone(ret) ? 16777215 : ret ? 1 : 0;
    },
    __wbg___wbindgen_debug_string_0accd80f45e5faa2: function(arg0, arg1) {
      const ret = debugString(arg1);
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg___wbindgen_in_70a403a56e771704: function(arg0, arg1) {
      const ret = arg0 in arg1;
      return ret;
    },
    __wbg___wbindgen_is_bigint_6ffd6468a9bc44b9: function(arg0) {
      const ret = typeof arg0 === "bigint";
      return ret;
    },
    __wbg___wbindgen_is_function_754e9f305ff6029e: function(arg0) {
      const ret = typeof arg0 === "function";
      return ret;
    },
    __wbg___wbindgen_is_null_87c3bfe968c6a5ad: function(arg0) {
      const ret = arg0 === null;
      return ret;
    },
    __wbg___wbindgen_is_object_56732c2bc353f41d: function(arg0) {
      const val = arg0;
      const ret = typeof val === "object" && val !== null;
      return ret;
    },
    __wbg___wbindgen_is_string_c236cabd84a4d769: function(arg0) {
      const ret = typeof arg0 === "string";
      return ret;
    },
    __wbg___wbindgen_is_undefined_67b456be8673d3d7: function(arg0) {
      const ret = arg0 === void 0;
      return ret;
    },
    __wbg___wbindgen_jsval_eq_1068e624fa87f6ab: function(arg0, arg1) {
      const ret = arg0 === arg1;
      return ret;
    },
    __wbg___wbindgen_jsval_loose_eq_2c56564c75129511: function(arg0, arg1) {
      const ret = arg0 == arg1;
      return ret;
    },
    __wbg___wbindgen_number_get_9bb1761122181af2: function(arg0, arg1) {
      const obj = arg1;
      const ret = typeof obj === "number" ? obj : void 0;
      getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
    },
    __wbg___wbindgen_string_get_72bdf95d3ae505b1: function(arg0, arg1) {
      const obj = arg1;
      const ret = typeof obj === "string" ? obj : void 0;
      var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      var len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg___wbindgen_throw_1506f2235d1bdba0: function(arg0, arg1) {
      throw new Error(getStringFromWasm0(arg0, arg1));
    },
    __wbg__wbg_cb_unref_61db23ac97f16c31: function(arg0) {
      arg0._wbg_cb_unref();
    },
    __wbg_abort_2ec46222bf378517: function(arg0) {
      arg0.abort();
    },
    __wbg_abort_8181aab9111326c6: function() {
      return handleError(function(arg0) {
        arg0.abort();
      }, arguments);
    },
    __wbg_abort_b29d719932441c95: function(arg0, arg1) {
      arg0.abort(arg1);
    },
    __wbg_addEventListener_5593b0efd622abd6: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4) {
        arg0.addEventListener(getStringFromWasm0(arg1, arg2), arg3, arg4);
      }, arguments);
    },
    __wbg_addEventListener_7c5a0db2b2826a06: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        arg0.addEventListener(getStringFromWasm0(arg1, arg2), arg3);
      }, arguments);
    },
    __wbg_append_e1746995edcb0170: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4) {
        arg0.append(getStringFromWasm0(arg1, arg2), getStringFromWasm0(arg3, arg4));
      }, arguments);
    },
    __wbg_arrayBuffer_05927079aabe6d46: function() {
      return handleError(function(arg0) {
        const ret = arg0.arrayBuffer();
        return ret;
      }, arguments);
    },
    __wbg_bound_784eebcb3ba72fdc: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        const ret = IDBKeyRange.bound(arg0, arg1, arg2 !== 0, arg3 !== 0);
        return ret;
      }, arguments);
    },
    __wbg_call_6e37a87ff352da3d: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4) {
        const ret = arg0.call(arg1, arg2, arg3, arg4);
        return ret;
      }, arguments);
    },
    __wbg_call_8a89609d89f6608a: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.call(arg1);
        return ret;
      }, arguments);
    },
    __wbg_call_9c758de292015997: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.call(arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_clearInterval_26ba580547547579: function(arg0) {
      const ret = clearInterval(arg0);
      return ret;
    },
    __wbg_clearTimeout_1daad5c6ee4fcd3b: function(arg0) {
      const ret = clearTimeout(arg0);
      return ret;
    },
    __wbg_clientstorage_new: function(arg0) {
      const ret = ClientStorage.__wrap(arg0);
      return ret;
    },
    __wbg_close_9acc00cbca310439: function() {
      return handleError(function(arg0) {
        arg0.close();
      }, arguments);
    },
    __wbg_code_27a1f220ebdc7c36: function(arg0) {
      const ret = arg0.code;
      return ret;
    },
    __wbg_commit_e9c1332714c53826: function() {
      return handleError(function(arg0) {
        arg0.commit();
      }, arguments);
    },
    __wbg_count_2377f53b855acb91: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.count(arg1);
        return ret;
      }, arguments);
    },
    __wbg_createObjectStore_b0026c277d41acee: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.createObjectStore(getStringFromWasm0(arg1, arg2));
        return ret;
      }, arguments);
    },
    __wbg_crypto_38df2bab126b63dc: function(arg0) {
      const ret = arg0.crypto;
      return ret;
    },
    __wbg_data_bd354b70c783c66e: function(arg0) {
      const ret = arg0.data;
      return ret;
    },
    __wbg_dispatchEvent_9e344ca144dd9545: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.dispatchEvent(arg1);
        return ret;
      }, arguments);
    },
    __wbg_done_60cf307fcc680536: function(arg0) {
      const ret = arg0.done;
      return ret;
    },
    __wbg_entries_04b37a02507f1713: function(arg0) {
      const ret = Object.entries(arg0);
      return ret;
    },
    __wbg_entries_18ec04521d5991e6: function(arg0) {
      const ret = arg0.entries();
      return ret;
    },
    __wbg_error_985b30da1dbc038a: function(arg0, arg1) {
      console.error(getStringFromWasm0(arg0, arg1));
    },
    __wbg_error_a6fa202b58aa1cd3: function(arg0, arg1) {
      let deferred0_0;
      let deferred0_1;
      try {
        deferred0_0 = arg0;
        deferred0_1 = arg1;
        console.error(getStringFromWasm0(arg0, arg1));
      } finally {
        wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
      }
    },
    __wbg_error_c428f3c74ce396f0: function(arg0, arg1) {
      console.error(getStringFromWasm0(arg0, arg1));
    },
    __wbg_error_c6b70769322af78e: function() {
      return handleError(function(arg0) {
        const ret = arg0.error;
        return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
      }, arguments);
    },
    __wbg_fetch_344c8d3849002659: function(arg0, arg1) {
      const ret = arg0.fetch(arg1);
      return ret;
    },
    __wbg_fetch_7a37768ab67c5bd8: function(arg0) {
      const ret = fetch(arg0);
      return ret;
    },
    __wbg_from_d300fe49deab18f5: function(arg0) {
      const ret = Array.from(arg0);
      return ret;
    },
    __wbg_getAllKeys_a074d406f84c2728: function() {
      return handleError(function(arg0) {
        const ret = arg0.getAllKeys();
        return ret;
      }, arguments);
    },
    __wbg_getRandomValues_76dfc69825c9c552: function() {
      return handleError(function(arg0, arg1) {
        globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
      }, arguments);
    },
    __wbg_getRandomValues_c44a50d8cfdaebeb: function() {
      return handleError(function(arg0, arg1) {
        arg0.getRandomValues(arg1);
      }, arguments);
    },
    __wbg_getTime_00b3f7db575e4ef5: function(arg0) {
      const ret = arg0.getTime();
      return ret;
    },
    __wbg_get_1f8f054ddbaa7db2: function() {
      return handleError(function(arg0, arg1) {
        const ret = Reflect.get(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_get_2b48c7d0d006a781: function(arg0, arg1) {
      const ret = arg0[arg1 >>> 0];
      return ret;
    },
    __wbg_get_da604e1ff21c0a31: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.get(arg1);
        return ret;
      }, arguments);
    },
    __wbg_get_de6a0f7d4d18a304: function() {
      return handleError(function(arg0, arg1) {
        const ret = Reflect.get(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_get_unchecked_33f6e5c9e2f2d6b2: function(arg0, arg1) {
      const ret = arg0[arg1 >>> 0];
      return ret;
    },
    __wbg_get_with_ref_key_6412cf3094599694: function(arg0, arg1) {
      const ret = arg0[arg1];
      return ret;
    },
    __wbg_get_with_ref_key_f64427178466f623: function(arg0, arg1) {
      const ret = arg0[arg1];
      return ret;
    },
    __wbg_global_e30ac0b7684506d0: function(arg0) {
      const ret = arg0.global;
      return ret;
    },
    __wbg_has_73740b27f436fed3: function() {
      return handleError(function(arg0, arg1) {
        const ret = Reflect.has(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_headers_0feb63d2d374b44a: function(arg0) {
      const ret = arg0.headers;
      return ret;
    },
    __wbg_indexedDB_a2139150e2ea2a08: function() {
      return handleError(function(arg0) {
        const ret = arg0.indexedDB;
        return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
      }, arguments);
    },
    __wbg_indexedDB_de4665b213a42f5c: function() {
      return handleError(function(arg0) {
        const ret = arg0.indexedDB;
        return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
      }, arguments);
    },
    __wbg_indexedDB_efc6b2d2da4c0a64: function() {
      return handleError(function(arg0) {
        const ret = arg0.indexedDB;
        return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
      }, arguments);
    },
    __wbg_instanceof_ArrayBuffer_8f49811467741499: function(arg0) {
      let result;
      try {
        result = arg0 instanceof ArrayBuffer;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_DomException_11511f8b2e7ddbb0: function(arg0) {
      let result;
      try {
        result = arg0 instanceof DOMException;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_Error_94c8c9d9e410014a: function(arg0) {
      let result;
      try {
        result = arg0 instanceof Error;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_IdbDatabase_6269eed212b73486: function(arg0) {
      let result;
      try {
        result = arg0 instanceof IDBDatabase;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_IdbRequest_8bedeb1e0bf7b73d: function(arg0) {
      let result;
      try {
        result = arg0 instanceof IDBRequest;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_Object_873c13f9f41aec78: function(arg0) {
      let result;
      try {
        result = arg0 instanceof Object;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_Response_cb984bd66d7bd408: function(arg0) {
      let result;
      try {
        result = arg0 instanceof Response;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_Uint8Array_86f30649f63ef9c2: function(arg0) {
      let result;
      try {
        result = arg0 instanceof Uint8Array;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_isArray_67c2c9c4313f4448: function(arg0) {
      const ret = Array.isArray(arg0);
      return ret;
    },
    __wbg_isSafeInteger_66acec27e09e99a7: function(arg0) {
      const ret = Number.isSafeInteger(arg0);
      return ret;
    },
    __wbg_iterator_8732428d309e270e: function() {
      const ret = Symbol.iterator;
      return ret;
    },
    __wbg_keys_19cb80412a6f5349: function(arg0) {
      const ret = Object.keys(arg0);
      return ret;
    },
    __wbg_length_4a591ecaa01354d9: function(arg0) {
      const ret = arg0.length;
      return ret;
    },
    __wbg_length_66f1a4b2e9026940: function(arg0) {
      const ret = arg0.length;
      return ret;
    },
    __wbg_log_a59d8c7edb6184e8: function(arg0, arg1) {
      console.log(getStringFromWasm0(arg0, arg1));
    },
    __wbg_lowerBound_81295132fc976174: function() {
      return handleError(function(arg0, arg1) {
        const ret = IDBKeyRange.lowerBound(arg0, arg1 !== 0);
        return ret;
      }, arguments);
    },
    __wbg_message_40300ed2d1f8bdc6: function(arg0) {
      const ret = arg0.message;
      return ret;
    },
    __wbg_message_60b50f96f056eb26: function(arg0, arg1) {
      const ret = arg1.message;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_msCrypto_bd5a034af96bcba6: function(arg0) {
      const ret = arg0.msCrypto;
      return ret;
    },
    __wbg_name_2e3d97e5d7abee6d: function(arg0) {
      const ret = arg0.name;
      return ret;
    },
    __wbg_name_dc2be25217995f03: function(arg0, arg1) {
      const ret = arg1.name;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_new_0_445c13a750296eb6: function() {
      const ret = /* @__PURE__ */ new Date();
      return ret;
    },
    __wbg_new_0d09705104e164af: function() {
      return handleError(function() {
        const ret = new AbortController();
        return ret;
      }, arguments);
    },
    __wbg_new_227d7c05414eb861: function() {
      const ret = new Error();
      return ret;
    },
    __wbg_new_50bb5ebeecef71a8: function(arg0, arg1) {
      const ret = new Error(getStringFromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_new_578aeef4b6b94378: function(arg0) {
      const ret = new Uint8Array(arg0);
      return ret;
    },
    __wbg_new_622fc80556be2e26: function() {
      const ret = /* @__PURE__ */ new Map();
      return ret;
    },
    __wbg_new_b682b81e8eaaf027: function(arg0, arg1) {
      try {
        var state0 = { a: arg0, b: arg1 };
        var cb0 = (arg02, arg12) => {
          const a = state0.a;
          state0.a = 0;
          try {
            return wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined_______true_(a, state0.b, arg02, arg12);
          } finally {
            state0.a = a;
          }
        };
        const ret = new Promise(cb0);
        return ret;
      } finally {
        state0.a = 0;
      }
    },
    __wbg_new_ce1ab61c1c2b300d: function() {
      const ret = new Object();
      return ret;
    },
    __wbg_new_d7e476b433a26bea: function() {
      return handleError(function(arg0, arg1) {
        const ret = new WebSocket(getStringFromWasm0(arg0, arg1));
        return ret;
      }, arguments);
    },
    __wbg_new_d90091b82fdf5b91: function() {
      const ret = new Array();
      return ret;
    },
    __wbg_new_e436d06bc8e77460: function() {
      return handleError(function() {
        const ret = new Headers();
        return ret;
      }, arguments);
    },
    __wbg_new_from_slice_18fa1f71286d66b8: function(arg0, arg1) {
      const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_new_typed_bf31d18f92484486: function(arg0, arg1) {
      try {
        var state0 = { a: arg0, b: arg1 };
        var cb0 = (arg02, arg12) => {
          const a = state0.a;
          state0.a = 0;
          try {
            return wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined_______true_(a, state0.b, arg02, arg12);
          } finally {
            state0.a = a;
          }
        };
        const ret = new Promise(cb0);
        return ret;
      } finally {
        state0.a = 0;
      }
    },
    __wbg_new_with_event_init_dict_24eeec8dc301ee91: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = new CloseEvent(getStringFromWasm0(arg0, arg1), arg2);
        return ret;
      }, arguments);
    },
    __wbg_new_with_length_36a4998e27b014c5: function(arg0) {
      const ret = new Uint8Array(arg0 >>> 0);
      return ret;
    },
    __wbg_new_with_str_and_init_bcd02b79a793d27f: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = new Request(getStringFromWasm0(arg0, arg1), arg2);
        return ret;
      }, arguments);
    },
    __wbg_new_with_u8_array_sequence_72c2afc92d790182: function() {
      return handleError(function(arg0) {
        const ret = new Blob(arg0);
        return ret;
      }, arguments);
    },
    __wbg_next_9e03acdf51c4960d: function(arg0) {
      const ret = arg0.next;
      return ret;
    },
    __wbg_next_eb8ca7351fa27906: function() {
      return handleError(function(arg0) {
        const ret = arg0.next();
        return ret;
      }, arguments);
    },
    __wbg_node_84ea875411254db1: function(arg0) {
      const ret = arg0.node;
      return ret;
    },
    __wbg_now_190933fa139cc119: function() {
      const ret = Date.now();
      return ret;
    },
    __wbg_now_55c5352b4b61d145: function(arg0) {
      const ret = arg0.now();
      return ret;
    },
    __wbg_objectStore_3543800bbd45bd10: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.objectStore(getStringFromWasm0(arg1, arg2));
        return ret;
      }, arguments);
    },
    __wbg_of_57145fdec12d159f: function(arg0) {
      const ret = Array.of(arg0);
      return ret;
    },
    __wbg_oldVersion_a1391e4372e57270: function(arg0) {
      const ret = arg0.oldVersion;
      return ret;
    },
    __wbg_open_9aea2f85746bb03e: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        const ret = arg0.open(getStringFromWasm0(arg1, arg2), arg3 >>> 0);
        return ret;
      }, arguments);
    },
    __wbg_performance_aa4d78060a5b8a2f: function(arg0) {
      const ret = arg0.performance;
      return ret;
    },
    __wbg_postMessage_e8c4bd80b9d48c72: function() {
      return handleError(function(arg0, arg1) {
        arg0.postMessage(arg1);
      }, arguments);
    },
    __wbg_process_44c7a14e11e9f69e: function(arg0) {
      const ret = arg0.process;
      return ret;
    },
    __wbg_prototypesetcall_3249fc62a0fafa30: function(arg0, arg1, arg2) {
      Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
    },
    __wbg_push_a6822215aa43e71c: function(arg0, arg1) {
      const ret = arg0.push(arg1);
      return ret;
    },
    __wbg_put_7c62b73aaa690835: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.put(arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_queueMicrotask_35c611f4a14830b2: function(arg0) {
      queueMicrotask(arg0);
    },
    __wbg_queueMicrotask_404ed0a58e0b63cc: function(arg0) {
      const ret = arg0.queueMicrotask;
      return ret;
    },
    __wbg_randomFillSync_6c25eac9869eb53c: function() {
      return handleError(function(arg0, arg1) {
        arg0.randomFillSync(arg1);
      }, arguments);
    },
    __wbg_readyState_490503c1fa8f8dd6: function(arg0) {
      const ret = arg0.readyState;
      return ret;
    },
    __wbg_readyState_a5952975675bdce3: function(arg0) {
      const ret = arg0.readyState;
      return (__wbindgen_enum_IdbRequestReadyState.indexOf(ret) + 1 || 3) - 1;
    },
    __wbg_reason_4624d424a130e5b2: function(arg0, arg1) {
      const ret = arg1.reason;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_removeEventListener_5f35962e6c0b2ddc: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        arg0.removeEventListener(getStringFromWasm0(arg1, arg2), arg3);
      }, arguments);
    },
    __wbg_require_b4edbdcf3e2a1ef0: function() {
      return handleError(function() {
        const ret = module.require;
        return ret;
      }, arguments);
    },
    __wbg_resolve_25a7e548d5881dca: function(arg0) {
      const ret = Promise.resolve(arg0);
      return ret;
    },
    __wbg_result_ff12cdde488eeeb6: function() {
      return handleError(function(arg0) {
        const ret = arg0.result;
        return ret;
      }, arguments);
    },
    __wbg_send_057c26ad18c5735a: function() {
      return handleError(function(arg0, arg1) {
        arg0.send(arg1);
      }, arguments);
    },
    __wbg_send_35647f35f8bdac5d: function() {
      return handleError(function(arg0, arg1, arg2) {
        arg0.send(getStringFromWasm0(arg1, arg2));
      }, arguments);
    },
    __wbg_setInterval_cbf1c35c6a692d37: function() {
      return handleError(function(arg0, arg1) {
        const ret = setInterval(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_setTimeout_05a790c35d76ff25: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.setTimeout(arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_setTimeout_6a5e2e8547f6472a: function(arg0, arg1) {
      const ret = globalThis.setTimeout(arg0, arg1);
      return ret;
    },
    __wbg_setTimeout_b4a9096784635514: function(arg0, arg1) {
      const ret = setTimeout(arg0, arg1);
      return ret;
    },
    __wbg_set_52b1e1eb5bed906a: function(arg0, arg1, arg2) {
      const ret = arg0.set(arg1, arg2);
      return ret;
    },
    __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
      arg0[arg1] = arg2;
    },
    __wbg_set_6e30c9374c26414c: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = Reflect.set(arg0, arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_set_binaryType_41994c453b95bdd2: function(arg0, arg1) {
      arg0.binaryType = __wbindgen_enum_BinaryType[arg1];
    },
    __wbg_set_body_36614c7e61546809: function(arg0, arg1) {
      arg0.body = arg1;
    },
    __wbg_set_cache_488ea16c11cbf20d: function(arg0, arg1) {
      arg0.cache = __wbindgen_enum_RequestCache[arg1];
    },
    __wbg_set_code_25b6ce5f12ee9e77: function(arg0, arg1) {
      arg0.code = arg1;
    },
    __wbg_set_credentials_fa9c491a27c4bdf0: function(arg0, arg1) {
      arg0.credentials = __wbindgen_enum_RequestCredentials[arg1];
    },
    __wbg_set_dca99999bba88a9a: function(arg0, arg1, arg2) {
      arg0[arg1 >>> 0] = arg2;
    },
    __wbg_set_f071dbb3bd088e0e: function(arg0, arg1, arg2) {
      arg0[arg1] = arg2;
    },
    __wbg_set_headers_7c1e39ece7826bec: function(arg0, arg1) {
      arg0.headers = arg1;
    },
    __wbg_set_method_7a6811dec7a4feff: function(arg0, arg1, arg2) {
      arg0.method = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_mode_c90e3667002857d4: function(arg0, arg1) {
      arg0.mode = __wbindgen_enum_RequestMode[arg1];
    },
    __wbg_set_onabort_3bfc2eace4993a6e: function(arg0, arg1) {
      arg0.onabort = arg1;
    },
    __wbg_set_once_27df5233613a51cd: function(arg0, arg1) {
      arg0.once = arg1 !== 0;
    },
    __wbg_set_oncomplete_a28cb2a97304f6ba: function(arg0, arg1) {
      arg0.oncomplete = arg1;
    },
    __wbg_set_onerror_0fb7d5efdde2428a: function(arg0, arg1) {
      arg0.onerror = arg1;
    },
    __wbg_set_onerror_9780b297cb208011: function(arg0, arg1) {
      arg0.onerror = arg1;
    },
    __wbg_set_onsuccess_5c1cbca6937b8511: function(arg0, arg1) {
      arg0.onsuccess = arg1;
    },
    __wbg_set_onupgradeneeded_32b6863375e792da: function(arg0, arg1) {
      arg0.onupgradeneeded = arg1;
    },
    __wbg_set_reason_c7fec9f2405be592: function(arg0, arg1, arg2) {
      arg0.reason = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_referrer_d2c1743cb1404fd3: function(arg0, arg1, arg2) {
      arg0.referrer = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_referrer_policy_0ad167d0b0f0713e: function(arg0, arg1) {
      arg0.referrerPolicy = __wbindgen_enum_ReferrerPolicy[arg1];
    },
    __wbg_set_signal_d9da62b3f215c821: function(arg0, arg1) {
      arg0.signal = arg1;
    },
    __wbg_signal_e03304a84df9ed09: function(arg0) {
      const ret = arg0.signal;
      return ret;
    },
    __wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
      const ret = arg1.stack;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_static_accessor_GLOBAL_9d53f2689e622ca1: function() {
      const ret = typeof global === "undefined" ? null : global;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_GLOBAL_THIS_a1a35cec07001a8a: function() {
      const ret = typeof globalThis === "undefined" ? null : globalThis;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_SELF_4c59f6c7ea29a144: function() {
      const ret = typeof self === "undefined" ? null : self;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_WINDOW_e70ae9f2eb052253: function() {
      const ret = typeof window === "undefined" ? null : window;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_status_00549d55b78d949e: function(arg0) {
      const ret = arg0.status;
      return ret;
    },
    __wbg_subarray_4aa221f6a4f5ab22: function(arg0, arg1, arg2) {
      const ret = arg0.subarray(arg1 >>> 0, arg2 >>> 0);
      return ret;
    },
    __wbg_target_baf3e983dceee053: function(arg0) {
      const ret = arg0.target;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_text_a17febec76d36501: function() {
      return handleError(function(arg0) {
        const ret = arg0.text();
        return ret;
      }, arguments);
    },
    __wbg_then_18f476d590e58992: function(arg0, arg1, arg2) {
      const ret = arg0.then(arg1, arg2);
      return ret;
    },
    __wbg_then_ac7b025999b52837: function(arg0, arg1) {
      const ret = arg0.then(arg1);
      return ret;
    },
    __wbg_toString_1fcc5569307bd3f3: function(arg0) {
      const ret = arg0.toString();
      return ret;
    },
    __wbg_toString_ceaa3435e9077b9a: function(arg0) {
      const ret = arg0.toString();
      return ret;
    },
    __wbg_transaction_125ff13a29042dba: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        const ret = arg0.transaction(getStringFromWasm0(arg1, arg2), __wbindgen_enum_IdbTransactionMode[arg3]);
        return ret;
      }, arguments);
    },
    __wbg_transaction_69ab9b1ee57ab5c0: function(arg0) {
      const ret = arg0.transaction;
      return ret;
    },
    __wbg_upperBound_31927334fa8259e7: function() {
      return handleError(function(arg0, arg1) {
        const ret = IDBKeyRange.upperBound(arg0, arg1 !== 0);
        return ret;
      }, arguments);
    },
    __wbg_url_6808f1c468f2d0cd: function(arg0, arg1) {
      const ret = arg1.url;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_value_f3625092ee4b37f4: function(arg0) {
      const ret = arg0.value;
      return ret;
    },
    __wbg_versions_276b2795b1c6a219: function(arg0) {
      const ret = arg0.versions;
      return ret;
    },
    __wbg_warn_2140d01b68ef6963: function(arg0, arg1) {
      console.warn(getStringFromWasm0(arg0, arg1));
    },
    __wbg_wasClean_9636ab9b65f5dbb9: function(arg0) {
      const ret = arg0.wasClean;
      return ret;
    },
    __wbindgen_cast_0000000000000001: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___wasm_bindgen_ec30e3649377a73___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_ec30e3649377a73___JsError___true_);
      return ret;
    },
    __wbindgen_cast_0000000000000002: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true_);
      return ret;
    },
    __wbindgen_cast_0000000000000003: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_Event__Event______true_);
      return ret;
    },
    __wbindgen_cast_0000000000000004: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true__3);
      return ret;
    },
    __wbindgen_cast_0000000000000005: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_IdbVersionChangeEvent__IdbVersionChangeEvent__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_ec30e3649377a73___JsValue___true_);
      return ret;
    },
    __wbindgen_cast_0000000000000006: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true__5);
      return ret;
    },
    __wbindgen_cast_0000000000000007: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true_);
      return ret;
    },
    __wbindgen_cast_0000000000000008: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__1_);
      return ret;
    },
    __wbindgen_cast_0000000000000009: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__2_);
      return ret;
    },
    __wbindgen_cast_000000000000000a: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__3_);
      return ret;
    },
    __wbindgen_cast_000000000000000b: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__4_);
      return ret;
    },
    __wbindgen_cast_000000000000000c: function(arg0) {
      const ret = arg0;
      return ret;
    },
    __wbindgen_cast_000000000000000d: function(arg0, arg1) {
      const ret = getArrayU8FromWasm0(arg0, arg1);
      return ret;
    },
    __wbindgen_cast_000000000000000e: function(arg0, arg1) {
      const ret = getStringFromWasm0(arg0, arg1);
      return ret;
    },
    __wbindgen_cast_000000000000000f: function(arg0) {
      const ret = BigInt.asUintN(64, arg0);
      return ret;
    },
    __wbindgen_init_externref_table: function() {
      const table = wasm.__wbindgen_externrefs;
      const offset = table.grow(4);
      table.set(0, void 0);
      table.set(offset + 0, void 0);
      table.set(offset + 1, null);
      table.set(offset + 2, true);
      table.set(offset + 3, false);
    }
  };
  return {
    __proto__: null,
    "./smolmix_wasm_bg.js": import0
  };
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true_(arg0, arg1) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true_(arg0, arg1);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__1_(arg0, arg1) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__1_(arg0, arg1);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__2_(arg0, arg1) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__2_(arg0, arg1);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__3_(arg0, arg1) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__3_(arg0, arg1);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__4_(arg0, arg1) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke_______true__4_(arg0, arg1);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true_(arg0, arg1, arg2) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true_(arg0, arg1, arg2);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_Event__Event______true_(arg0, arg1, arg2) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_Event__Event______true_(arg0, arg1, arg2);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true__3(arg0, arg1, arg2) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true__3(arg0, arg1, arg2);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true__5(arg0, arg1, arg2) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_CloseEvent__CloseEvent______true__5(arg0, arg1, arg2);
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___wasm_bindgen_ec30e3649377a73___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_ec30e3649377a73___JsError___true_(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___wasm_bindgen_ec30e3649377a73___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_ec30e3649377a73___JsError___true_(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_IdbVersionChangeEvent__IdbVersionChangeEvent__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_ec30e3649377a73___JsValue___true_(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___web_sys_4ea95be847ef7bd6___features__gen_IdbVersionChangeEvent__IdbVersionChangeEvent__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_ec30e3649377a73___JsValue___true_(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined_______true_(arg0, arg1, arg2, arg3) {
  wasm.wasm_bindgen_ec30e3649377a73___convert__closures_____invoke___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined___js_sys_7b4920978f5dd32d___Function_fn_wasm_bindgen_ec30e3649377a73___JsValue_____wasm_bindgen_ec30e3649377a73___sys__Undefined_______true_(arg0, arg1, arg2, arg3);
}
var __wbindgen_enum_BinaryType = ["blob", "arraybuffer"];
var __wbindgen_enum_IdbRequestReadyState = ["pending", "done"];
var __wbindgen_enum_IdbTransactionMode = ["readonly", "readwrite", "versionchange", "readwriteflush", "cleanup"];
var __wbindgen_enum_ReferrerPolicy = ["", "no-referrer", "no-referrer-when-downgrade", "origin", "origin-when-cross-origin", "unsafe-url", "same-origin", "strict-origin", "strict-origin-when-cross-origin"];
var __wbindgen_enum_RequestCache = ["default", "no-store", "reload", "no-cache", "force-cache", "only-if-cached"];
var __wbindgen_enum_RequestCredentials = ["omit", "same-origin", "include"];
var __wbindgen_enum_RequestMode = ["same-origin", "no-cors", "cors", "navigate"];
var AcknowledgementsWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_acknowledgementswasm_free(ptr, 1));
var AnonymousSenderTagFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_anonymoussendertag_free(ptr, 1));
var ClientStorageFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_clientstorage_free(ptr, 1));
var CoverTrafficWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_covertrafficwasm_free(ptr, 1));
var DebugWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_debugwasm_free(ptr, 1));
var ForgetMeWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_forgetmewasm_free(ptr, 1));
var GatewayConnectionWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_gatewayconnectionwasm_free(ptr, 1));
var RememberMeWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_remembermewasm_free(ptr, 1));
var ReplySurbsWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_replysurbswasm_free(ptr, 1));
var StatsReportingWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_statsreportingwasm_free(ptr, 1));
var TopologyWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_topologywasm_free(ptr, 1));
var TrafficWasmFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_trafficwasm_free(ptr, 1));
function addToExternrefTable0(obj) {
  const idx = wasm.__externref_table_alloc();
  wasm.__wbindgen_externrefs.set(idx, obj);
  return idx;
}
function _assertClass(instance, klass) {
  if (!(instance instanceof klass)) {
    throw new Error(`expected instance of ${klass.name}`);
  }
}
var CLOSURE_DTORS = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((state) => wasm.__wbindgen_destroy_closure(state.a, state.b));
function debugString(val) {
  const type = typeof val;
  if (type == "number" || type == "boolean" || val == null) {
    return `${val}`;
  }
  if (type == "string") {
    return `"${val}"`;
  }
  if (type == "symbol") {
    const description = val.description;
    if (description == null) {
      return "Symbol";
    } else {
      return `Symbol(${description})`;
    }
  }
  if (type == "function") {
    const name = val.name;
    if (typeof name == "string" && name.length > 0) {
      return `Function(${name})`;
    } else {
      return "Function";
    }
  }
  if (Array.isArray(val)) {
    const length = val.length;
    let debug = "[";
    if (length > 0) {
      debug += debugString(val[0]);
    }
    for (let i = 1; i < length; i++) {
      debug += ", " + debugString(val[i]);
    }
    debug += "]";
    return debug;
  }
  const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
  let className;
  if (builtInMatches && builtInMatches.length > 1) {
    className = builtInMatches[1];
  } else {
    return toString.call(val);
  }
  if (className == "Object") {
    try {
      return "Object(" + JSON.stringify(val) + ")";
    } catch (_) {
      return "Object";
    }
  }
  if (val instanceof Error) {
    return `${val.name}: ${val.message}
${val.stack}`;
  }
  return className;
}
function getArrayU8FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}
var cachedDataViewMemory0 = null;
function getDataViewMemory0() {
  if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || cachedDataViewMemory0.buffer.detached === void 0 && cachedDataViewMemory0.buffer !== wasm.memory.buffer) {
    cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
  }
  return cachedDataViewMemory0;
}
function getStringFromWasm0(ptr, len) {
  return decodeText(ptr >>> 0, len);
}
var cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
  if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
    cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
  }
  return cachedUint8ArrayMemory0;
}
function handleError(f, args) {
  try {
    return f.apply(this, args);
  } catch (e) {
    const idx = addToExternrefTable0(e);
    wasm.__wbindgen_exn_store(idx);
  }
}
function isLikeNone(x) {
  return x === void 0 || x === null;
}
function makeMutClosure(arg0, arg1, f) {
  const state = { a: arg0, b: arg1, cnt: 1 };
  const real = (...args) => {
    state.cnt++;
    const a = state.a;
    state.a = 0;
    try {
      return f(a, state.b, ...args);
    } finally {
      state.a = a;
      real._wbg_cb_unref();
    }
  };
  real._wbg_cb_unref = () => {
    if (--state.cnt === 0) {
      wasm.__wbindgen_destroy_closure(state.a, state.b);
      state.a = 0;
      CLOSURE_DTORS.unregister(state);
    }
  };
  CLOSURE_DTORS.register(real, state, state);
  return real;
}
function passStringToWasm0(arg, malloc, realloc) {
  if (realloc === void 0) {
    const buf = cachedTextEncoder.encode(arg);
    const ptr2 = malloc(buf.length, 1) >>> 0;
    getUint8ArrayMemory0().subarray(ptr2, ptr2 + buf.length).set(buf);
    WASM_VECTOR_LEN = buf.length;
    return ptr2;
  }
  let len = arg.length;
  let ptr = malloc(len, 1) >>> 0;
  const mem = getUint8ArrayMemory0();
  let offset = 0;
  for (; offset < len; offset++) {
    const code = arg.charCodeAt(offset);
    if (code > 127) break;
    mem[ptr + offset] = code;
  }
  if (offset !== len) {
    if (offset !== 0) {
      arg = arg.slice(offset);
    }
    ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
    const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
    const ret = cachedTextEncoder.encodeInto(arg, view);
    offset += ret.written;
    ptr = realloc(ptr, len, offset, 1) >>> 0;
  }
  WASM_VECTOR_LEN = offset;
  return ptr;
}
function takeFromExternrefTable0(idx) {
  const value = wasm.__wbindgen_externrefs.get(idx);
  wasm.__externref_table_dealloc(idx);
  return value;
}
var cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
var MAX_SAFARI_DECODE_BYTES = 2146435072;
var numBytesDecoded = 0;
function decodeText(ptr, len) {
  numBytesDecoded += len;
  if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
    cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
    cachedTextDecoder.decode();
    numBytesDecoded = len;
  }
  return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}
var cachedTextEncoder = new TextEncoder();
if (!("encodeInto" in cachedTextEncoder)) {
  cachedTextEncoder.encodeInto = function(arg, view) {
    const buf = cachedTextEncoder.encode(arg);
    view.set(buf);
    return {
      read: arg.length,
      written: buf.length
    };
  };
}
var WASM_VECTOR_LEN = 0;
var wasmModule;
var wasmInstance;
var wasm;
function __wbg_finalize_init(instance, module2) {
  wasmInstance = instance;
  wasm = instance.exports;
  wasmModule = module2;
  cachedDataViewMemory0 = null;
  cachedUint8ArrayMemory0 = null;
  wasm.__wbindgen_start();
  return wasm;
}
async function __wbg_load(module2, imports) {
  if (typeof Response === "function" && module2 instanceof Response) {
    if (typeof WebAssembly.instantiateStreaming === "function") {
      try {
        return await WebAssembly.instantiateStreaming(module2, imports);
      } catch (e) {
        const validResponse = module2.ok && expectedResponseType(module2.type);
        if (validResponse && module2.headers.get("Content-Type") !== "application/wasm") {
          console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);
        } else {
          throw e;
        }
      }
    }
    const bytes = await module2.arrayBuffer();
    return await WebAssembly.instantiate(bytes, imports);
  } else {
    const instance = await WebAssembly.instantiate(module2, imports);
    if (instance instanceof WebAssembly.Instance) {
      return { instance, module: module2 };
    } else {
      return instance;
    }
  }
  function expectedResponseType(type) {
    switch (type) {
      case "basic":
      case "cors":
      case "default":
        return true;
    }
    return false;
  }
}
async function __wbg_init(module_or_path) {
  if (wasm !== void 0) return wasm;
  if (module_or_path !== void 0) {
    if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
      ({ module_or_path } = module_or_path);
    } else {
      console.warn("using deprecated parameters for the initialization function; pass a single object instead");
    }
  }
  if (module_or_path === void 0) {
    module_or_path = new URL("smolmix_wasm_bg.wasm", import.meta.url);
  }
  const imports = __wbg_get_imports();
  if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) {
    module_or_path = fetch(module_or_path);
  }
  const { instance, module: module2 } = await __wbg_load(await module_or_path, imports);
  return __wbg_finalize_init(instance, module2);
}

// ../../../.cache/nym-split/nym/sdk/typescript/packages/mix-tunnel/src/api.ts
var createTunnelApi = () => ({
  setupMixTunnel: async (opts) => {
    const { debug, ...wasmOpts } = opts ?? {};
    if (debug !== void 0) setDebugLogging(debug);
    await setupMixTunnel(wasmOpts);
  },
  disconnectMixTunnel: () => disconnectMixTunnel(),
  getTunnelState: async () => getTunnelState(),
  mixFetch: (url, init) => mixFetch(url, init),
  mixDNS: (hostname) => mixDNS(hostname),
  mixWebSocket: (url, protocols, onEvent) => mixWebSocket(url, protocols, onEvent),
  wsSend: async (handleId, data) => wsSend(handleId, data),
  wsClose: async (handleId, code, reason) => wsClose(handleId, code, reason)
});

// ../../../.cache/nym-split/nym/sdk/typescript/packages/mix-tunnel/src/node.ts
if (typeof globalThis.CloseEvent === "undefined") {
  class CloseEventPolyfill extends Event {
    code;
    reason;
    wasClean;
    constructor(type, eventInit = {}) {
      super(type, eventInit);
      this.code = eventInit.code ?? 0;
      this.reason = eventInit.reason ?? "";
      this.wasClean = eventInit.wasClean ?? false;
    }
  }
  Object.defineProperty(globalThis, "CloseEvent", {
    value: CloseEventPolyfill,
    writable: true,
    configurable: true
  });
}
var tunnelPromise;
var createTunnel = async () => {
  const bytes = await readFile(new URL("./smolmix_wasm_bg.wasm", import.meta.url));
  await __wbg_init({ module_or_path: bytes });
  main();
  return createTunnelApi();
};
var getMixTunnel = async () => {
  if (!tunnelPromise) {
    tunnelPromise = createTunnel();
  }
  return tunnelPromise;
};
var setupMixTunnel2 = async (opts) => {
  const tunnel = await getMixTunnel();
  await tunnel.setupMixTunnel(opts);
};

// ../node_modules/@nymproject/mix-fetch/dist/request.js
var isRequest = (input) => typeof input === "object" && input !== null && typeof input.url === "string" && typeof input.method === "string";
var toPlainHeaders = (headers) => {
  const plain = {};
  new Headers(headers).forEach((value, name) => {
    plain[name] = value;
  });
  return plain;
};
var toBody = async (body) => {
  if (body === null || body === void 0)
    return {};
  if (typeof body === "string")
    return { bytes: body, contentType: "text/plain;charset=UTF-8" };
  if (body instanceof ArrayBuffer)
    return { bytes: new Uint8Array(body) };
  if (ArrayBuffer.isView(body))
    return { bytes: new Uint8Array(body.buffer, body.byteOffset, body.byteLength) };
  const encoded = new Response(body);
  return {
    bytes: new Uint8Array(await encoded.arrayBuffer()),
    contentType: encoded.headers.get("content-type") ?? void 0
  };
};
var NORMALISED_METHODS = /* @__PURE__ */ new Set(["DELETE", "GET", "HEAD", "OPTIONS", "POST", "PUT"]);
var normaliseMethod = (method) => NORMALISED_METHODS.has(method.toUpperCase()) ? method.toUpperCase() : method;
var pickSignal = (input, init) => {
  if (init?.signal !== void 0)
    return init.signal;
  return isRequest(input) ? input.signal : void 0;
};
var toMixRequest = async (input, init) => {
  const request = isRequest(input) ? input : void 0;
  const url = request ? request.url : String(input);
  const method = normaliseMethod(init?.method ?? request?.method ?? "GET");
  const headers = toPlainHeaders(init?.headers ?? request?.headers);
  let body = init?.body;
  if (body == null && request?.body)
    body = await request.arrayBuffer();
  if (body != null && (method === "GET" || method === "HEAD")) {
    throw new TypeError(`a ${method} request cannot have a body`);
  }
  const { bytes, contentType } = await toBody(body);
  if (contentType && headers["content-type"] === void 0)
    headers["content-type"] = contentType;
  const redirect = init?.redirect ?? request?.redirect;
  return {
    url,
    init: {
      method,
      headers,
      body: bytes,
      ...redirect ? { redirect } : {}
    }
  };
};
var NULL_BODY_STATUSES = /* @__PURE__ */ new Set([204, 205, 304]);
var toResponse = (raw) => (
  // `raw.body` is typed `Uint8Array<ArrayBufferLike>`, which BodyInit does not accept
  // because of SharedArrayBuffer. The wasm always returns a non-shared array.
  new Response(NULL_BODY_STATUSES.has(raw.status) ? null : raw.body, {
    status: raw.status,
    statusText: raw.statusText,
    headers: new Headers(raw.headers)
  })
);
var withSignal = (work, signal) => {
  if (!signal)
    return work;
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    if (signal.aborted)
      onAbort();
    else
      signal.addEventListener("abort", onAbort, { once: true });
  });
};

// ../node_modules/@nymproject/mix-fetch/dist/index.js
var mixFetch2 = async (input, init) => {
  const signal = pickSignal(input, init);
  signal?.throwIfAborted();
  const send = async () => {
    const request = await toMixRequest(input, init);
    const tunnel = await getMixTunnel();
    signal?.throwIfAborted();
    return toResponse(await tunnel.mixFetch(request.url, request.init));
  };
  return withSignal(send(), signal);
};
export { setupMixTunnel2 as setupMixTunnel, mixFetch2 as mixFetch, getMixTunnel };
