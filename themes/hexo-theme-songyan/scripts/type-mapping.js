/**
 * 「松烟」Hexo 文章类型映射插件 (type-mapping.js)
 * 两轨制：type ∈ {ci, post}（诗词页 / 文章页）
 * 优先级：Front-matter 显式 type > type_mapping 路径规则 > 默认 post
 * 兜底原则：严格白名单机制，任何未知或异常类型均降级为 post（文章页）；
 *          旧分卷归属（随笔/技术/项目）不再参与渲染，降级为 front-matter
 *          categories 元信息文字。
 */

/* global hexo */
'use strict';

hexo.extend.filter.register('before_post_render', function (data) {
  const themeConfig = hexo.theme ? hexo.theme.config : {};
  const map = (themeConfig && themeConfig.type_mapping) || {};
  const src = (data.source || '').replace(/\\/g, '/');

  // 只在用户未显式声明 type 时用路径兜底映射
  if (!data.type) {
    for (const [pattern, type] of Object.entries(map)) {
      // 提取目录前缀（去除通配符 ** 与 *）
      const prefix = pattern.replace(/\*\*.*$/, '').replace(/\*.*$/, '');
      if (prefix && (src.startsWith(prefix) || src.startsWith('_posts/' + prefix))) {
        data.type = type;
        break;
      }
    }
  }

  // 白名单校验，确保类型安全受控（两轨：ci / post）
  const validTypes = ['ci', 'post'];
  if (!validTypes.includes(data.type)) {
    data.type = 'post';
  }

  return data;
});

// 分阕由作者显式给出，原文句读保留。
hexo.extend.filter.register('after_post_render', function (data) {
  if (data.type !== 'ci' || typeof data.content !== 'string') return data;
  const split = Number(data.stanza_break);
  let paragraph = 0;
  let quoteDepth = 0;
  data.content = data.content.replace(/<\/?blockquote\b[^>]*>|<p(?:\s[^>]*)?>/gi, function (opening) {
    if (/^<blockquote/i.test(opening)) quoteDepth++;
    if (/^<\/blockquote/i.test(opening)) quoteDepth--;
    if (quoteDepth > 0 || !/^<p[\s>]/i.test(opening)) return opening;
    const starts = Number.isInteger(split) && split > 0 && paragraph === split;
    paragraph++;
    return starts ? opening.replace(/>$/, ' data-stanza-start="true">') : opening;
  });
  data.content = data.content.replace(/<span\b([^>]*\bclass=["'][^"']*\brhyme-dot\b[^"']*["'][^>]*)>([\s\S]*?)<\/span>/gi, '$2');
  data.content = data.content.replace(/(<p(?:\s[^>]*)?>)([\s\S]*?)(<\/p>)/g, function (_, opening, content, closing) {
    return opening + content.replace(/(<[^>]+>|&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);)|([，。！？；：、“”‘’（）《》〈〉「」『』【】〔〕…—,.!?;:])|((?<![a-z\d])[\da-z]{2}(?![a-z\d]))/gi, function (match, markup, punctuation, upright) {
      if (markup) return markup;
      const className = upright ? 'ci-inline-upright' : 'ci-punctuation';
      return '<span class="' + className + '">' + match + '</span>';
    }) + closing;
  });
  if (data.horizontal_sentence_lines === true) {
    // 原始段落用于竖排。横排跨逗号合行，但保留作者指定的分阕。
    data.horizontal_content = data.content.replace(/<\/p>\s*(<p>)/g, (boundary, opening, offset, html) => {
      const lastPunctuation = html.slice(0, offset).match(/([。！？.!?])(?:<\/span>)?\s*$/);
      return lastPunctuation ? boundary : '';
    });
  }
  return data;
});
