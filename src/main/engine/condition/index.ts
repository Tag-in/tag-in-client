export { chooseBranch, isBranch } from './branch.ts';
export { evaluate } from './evaluate.ts';
export { readFacts, readFactsFor } from './facts.ts';
export { chooseDuplicateBranch } from './duplicate.ts';
export { chooseExtractBranch } from './extract.ts';
export { resolveNode } from './resolve.ts';
export { conditionOperation, conditionPort } from './operation.ts';
export { isRule } from '../../../shared/condition/index.ts';
export type { Branch, FileFacts, Port, Rule } from './types.ts';
