// 파일을 바꾸는 fs API는 safe-fs 모듈에서만 쓴다 (docs/spec/file-safety.md). 읽기 API는 허용한다.
// shortcut: 변수 이름으로 계산한 속성(fs[name])과 함수 인자로 넘긴 fs 객체는 추적하지 않는다. 우회가 실제로 생기면 타입 정보 기반 규칙으로 바꾼다.

const FS_MODULES = new Set(['fs', 'node:fs', 'fs/promises', 'node:fs/promises']);

const WRITE_BASE = [
  'appendFile', 'chmod', 'chown', 'copyFile', 'cp', 'fchmod', 'fchown', 'fdatasync', 'fsync',
  'ftruncate', 'futimes', 'lchmod', 'lchown', 'link', 'lutimes', 'mkdir', 'mkdtemp',
  'mkdtempDisposable', 'open', 'rename', 'rm', 'rmdir', 'symlink', 'truncate', 'unlink',
  'utimes', 'write', 'writeFile', 'writev',
];
const WRITE_APIS = new Set([
  ...WRITE_BASE,
  ...WRITE_BASE.map((name) => `${name}Sync`),
  'createWriteStream',
]);

const keyName = (node, computed) =>
  !computed && node.type === 'Identifier' ? node.name
    : node.type === 'Literal' && typeof node.value === 'string' ? node.value
      : undefined;

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: { description: 'safe-fs 밖에서 파일을 바꾸는 fs API 사용 금지' },
    schema: [],
    messages: {
      write: "'{{name}}'은 파일을 바꾸는 API다. safe-fs 모듈을 거쳐서 쓴다.",
      reexport: 'fs 모듈을 다시 내보내지 않는다.',
      dynamic: 'fs 모듈은 정적 import로만 가져온다.',
    },
  },
  create(context) {
    const { sourceCode } = context;
    const report = (node, name) => context.report({ node, messageId: 'write', data: { name } });

    // fs 모듈 객체(또는 fs.promises)가 담긴 변수의 모든 사용처를 검사한다.
    function checkVariables(node) {
      for (const variable of sourceCode.getDeclaredVariables(node)) {
        for (const ref of variable.references) {
          if (ref.isRead()) checkObjectUse(ref.identifier);
        }
      }
    }

    function checkObjectUse(node) {
      const parent = node.parent;
      if (parent.type === 'MemberExpression' && parent.object === node) {
        const name = keyName(parent.property, parent.computed);
        if (WRITE_APIS.has(name)) report(parent, name);
        else if (name === 'promises') checkObjectUse(parent);
      } else if (parent.type === 'VariableDeclarator' && parent.init === node) {
        if (parent.id.type === 'ObjectPattern') checkPattern(parent.id, parent);
        else checkVariables(parent); // const f = fs;
      }
    }

    function checkPattern(pattern, declarator) {
      for (const prop of pattern.properties) {
        if (prop.type !== 'Property') continue;
        const name = keyName(prop.key, prop.computed);
        if (WRITE_APIS.has(name)) report(prop, name);
        else if (name === 'promises') {
          if (prop.value.type === 'ObjectPattern') checkPattern(prop.value, declarator);
          else if (prop.value.type === 'Identifier') {
            const variable = sourceCode.getDeclaredVariables(declarator).find((v) => v.name === prop.value.name);
            for (const ref of variable?.references ?? []) if (ref.isRead()) checkObjectUse(ref.identifier);
          }
        }
      }
    }

    const isFs = (source) => source && FS_MODULES.has(source.value);

    return {
      ImportDeclaration(node) {
        if (!isFs(node.source) || node.importKind === 'type') return;
        for (const spec of node.specifiers) {
          if (spec.type === 'ImportSpecifier') {
            if (spec.importKind === 'type') continue;
            const name = keyName(spec.imported, false);
            if (WRITE_APIS.has(name)) report(spec, name);
            else if (name === 'promises') checkVariables(spec);
          } else {
            checkVariables(spec); // import * as fs / import fs
          }
        }
      },
      ExportAllDeclaration(node) {
        if (isFs(node.source)) context.report({ node, messageId: 'reexport' });
      },
      ExportNamedDeclaration(node) {
        if (isFs(node.source)) context.report({ node, messageId: 'reexport' });
      },
      ImportExpression(node) {
        if (node.source.type === 'Literal' && isFs(node.source)) context.report({ node, messageId: 'dynamic' });
      },
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require' && isFs(node.arguments[0])) {
          context.report({ node, messageId: 'dynamic' });
        }
      },
    };
  },
};
