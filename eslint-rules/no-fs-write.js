const FS_MODULES = new Set(['fs', 'node:fs', 'fs/promises', 'node:fs/promises']);

const WRITE_BASE = [
  'appendFile',
  'chmod',
  'chown',
  'copyFile',
  'cp',
  'fchmod',
  'fchown',
  'fdatasync',
  'fsync',
  'ftruncate',
  'futimes',
  'lchmod',
  'lchown',
  'link',
  'lutimes',
  'mkdir',
  'mkdtemp',
  'mkdtempDisposable',
  'open',
  'rename',
  'rm',
  'rmdir',
  'symlink',
  'truncate',
  'unlink',
  'utimes',
  'write',
  'writeFile',
  'writev',
];

const WRITE_SYNC = WRITE_BASE.map((name) => `${name}Sync`);

const WRITE_APIS = new Set([...WRITE_BASE, ...WRITE_SYNC, 'createWriteStream']);

function keyName(node, computed) {
  if (!computed && node.type === 'Identifier') {
    return node.name;
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }

  return undefined;
}

function isFs(source) {
  return Boolean(source) && FS_MODULES.has(source.value);
}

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

    function reportWrite(node, name) {
      context.report({ node, messageId: 'write', data: { name } });
    }

    function checkReferences(variable) {
      for (const reference of variable.references) {
        if (reference.isRead()) {
          checkObjectUse(reference.identifier);
        }
      }
    }

    function checkVariables(node) {
      for (const variable of sourceCode.getDeclaredVariables(node)) {
        checkReferences(variable);
      }
    }

    function checkMember(member) {
      const name = keyName(member.property, member.computed);

      if (WRITE_APIS.has(name)) {
        reportWrite(member, name);
      } else if (name === 'promises') {
        checkObjectUse(member);
      }
    }

    function checkDeclarator(declarator) {
      if (declarator.id.type === 'ObjectPattern') {
        checkPattern(declarator.id, declarator);
      } else {
        checkVariables(declarator);
      }
    }

    function checkObjectUse(node) {
      const parent = node.parent;

      if (parent.type === 'MemberExpression' && parent.object === node) {
        checkMember(parent);
      } else if (parent.type === 'VariableDeclarator' && parent.init === node) {
        checkDeclarator(parent);
      }
    }

    function checkPromisesBinding(binding, declarator) {
      if (binding.type === 'ObjectPattern') {
        checkPattern(binding, declarator);

        return;
      }

      if (binding.type !== 'Identifier') {
        return;
      }

      const variables = sourceCode.getDeclaredVariables(declarator);
      const variable = variables.find((candidate) => candidate.name === binding.name);

      if (variable) {
        checkReferences(variable);
      }
    }

    function checkPattern(pattern, declarator) {
      for (const property of pattern.properties) {
        if (property.type !== 'Property') {
          continue;
        }

        const name = keyName(property.key, property.computed);

        if (WRITE_APIS.has(name)) {
          reportWrite(property, name);
        } else if (name === 'promises') {
          checkPromisesBinding(property.value, declarator);
        }
      }
    }

    function checkSpecifier(specifier) {
      if (specifier.type !== 'ImportSpecifier') {
        checkVariables(specifier);

        return;
      }

      if (specifier.importKind === 'type') {
        return;
      }

      const name = keyName(specifier.imported, false);

      if (WRITE_APIS.has(name)) {
        reportWrite(specifier, name);
      } else if (name === 'promises') {
        checkVariables(specifier);
      }
    }

    function checkReexport(node) {
      if (isFs(node.source)) {
        context.report({ node, messageId: 'reexport' });
      }
    }

    function reportDynamic(node) {
      context.report({ node, messageId: 'dynamic' });
    }

    return {
      ImportDeclaration(node) {
        if (!isFs(node.source) || node.importKind === 'type') {
          return;
        }

        for (const specifier of node.specifiers) {
          checkSpecifier(specifier);
        }
      },

      ExportAllDeclaration: checkReexport,

      ExportNamedDeclaration: checkReexport,

      ImportExpression(node) {
        if (node.source.type === 'Literal' && isFs(node.source)) {
          reportDynamic(node);
        }
      },

      CallExpression(node) {
        const isRequire = node.callee.type === 'Identifier' && node.callee.name === 'require';

        if (isRequire && isFs(node.arguments[0])) {
          reportDynamic(node);
        }
      },
    };
  },
};
