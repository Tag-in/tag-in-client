const meta = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]');

export const cspNonce = meta?.content ?? '';

Object.assign(globalThis, { __webpack_nonce__: cspNonce });
