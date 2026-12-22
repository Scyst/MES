const GRADIENT_COLORSPACE_RE = /\s+in\s+(?:oklab|oklch|lab|lch|srgb)\b/gi;

/**
 * PostCSS plugin for Tailwind CSS v4 backward compatibility on older Android Chrome / WebView:
 * 1. Strips `in oklab/oklch/lab/lch/srgb` from gradients and `--tw-gradient-*` variables (Chrome < 111).
 * 2. Adds `@supports not (translate: 0)` rules using `transform: translate3d(...)` for standalone `translate:` (Chrome < 104).
 */
export default function postcssTailwindV4LegacyCompat() {
  return {
    postcssPlugin: 'postcss-tailwind-v4-legacy-compat',
    OnceExit(root, { AtRule, Rule, Declaration }) {
      const translateFallbacks = [];

      root.walkDecls((decl) => {
        if (
          decl.value &&
          (decl.value.includes('gradient(') || decl.prop.startsWith('--tw-gradient')) &&
          GRADIENT_COLORSPACE_RE.test(decl.value)
        ) {
          GRADIENT_COLORSPACE_RE.lastIndex = 0;
          decl.value = decl.value.replace(GRADIENT_COLORSPACE_RE, '');
        }
      });

      root.walkRules((rule) => {
        let translateDecl = null;
        let hasTransform = false;

        rule.walkDecls((d) => {
          if (d.prop === 'translate') translateDecl = d;
          if (d.prop === 'transform') hasTransform = true;
        });

        if (!translateDecl || hasTransform) return;

        const mediaChain = [];
        let node = rule.parent;
        while (node && node.type !== 'root') {
          if (node.type === 'atrule' && node.name === 'media') {
            mediaChain.unshift(node.params);
          }
          node = node.parent;
        }

        const val = translateDecl.value.trim();
        const fallbackValue = val.includes('--tw-translate-')
          ? 'translate3d(var(--tw-translate-x, 0), var(--tw-translate-y, 0), 0)'
          : `translate(${val})`;

        translateFallbacks.push({
          selector: rule.selector,
          value: fallbackValue,
          mediaChain,
        });
      });

      if (translateFallbacks.length === 0) return;

      const supportsRule = new AtRule({ name: 'supports', params: 'not (translate: 0)' });

      for (const item of translateFallbacks) {
        const clonedRule = new Rule({ selector: item.selector });
        clonedRule.append(new Declaration({ prop: 'transform', value: item.value }));

        let container = supportsRule;
        for (const params of item.mediaChain) {
          const mediaAtRule = new AtRule({ name: 'media', params });
          container.append(mediaAtRule);
          container = mediaAtRule;
        }
        container.append(clonedRule);
      }

      root.append(supportsRule);
    },
  };
}

postcssTailwindV4LegacyCompat.postcss = true;
