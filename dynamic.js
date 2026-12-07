// 全局监听器在 renderTalks 内注册，用标志位保证只执行一次，避免重复绑定导致重复请求。
// 用 var 而不是 let：pjax 重新执行脚本时 let 重复声明会抛 SyntaxError，整个脚本都不会跑。
var talksRendered = false;
function renderTalks() {
    if (talksRendered) return;
    talksRendered = true;
    const FULL_SITE_URL = 'https://dyamic.mcxiafeng.top/';
    const TALK_CONTAINER = '#talk';
    const PAGE = 1;
    const PAGE_SIZE = 30;
    const DEFAULT_AVATAR = '/images/avatar.webp';
    const apiUrl = `${FULL_SITE_URL.replace(/\/+$/, '')}/api`;
    const talkContainer = document.querySelector(TALK_CONTAINER);
    if (!talkContainer) return;
    const limitText = document.querySelector('.talk-limit-text');
    const fullSiteLink = document.querySelector('.talk-full-site');
    if (limitText) limitText.textContent = PAGE === 1 ? `- 只展示最近${PAGE_SIZE}条说说` : `- 展示第${PAGE}页，每页最多${PAGE_SIZE}条说说`;
    if (fullSiteLink) fullSiteLink.href = FULL_SITE_URL;

    // Ech0 匿名访客身份：localStorage 里的随机 UUID。
    // 带上 X-Ech0-Visitor 头，列表/详情接口才会返回 reactions 及 reacted 状态。
    const VISITOR_KEY = 'ech0_visitor_id';
    const getVisitorId = () => {
        try {
            let id = localStorage.getItem(VISITOR_KEY);
            if (!id) {
                id = (crypto.randomUUID ? crypto.randomUUID() : 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2));
                localStorage.setItem(VISITOR_KEY, id);
            }
            return id;
        } catch { return 'anonymous'; }
    };
    const VISITOR_ID = getVisitorId();
    const apiHeaders = () => ({ 'Content-Type': 'application/json', 'X-Ech0-Visitor': VISITOR_ID });

    // Ech0 内置 7 种反应（GET /api/reactions 可拉取最新目录）
    const REACTION_CATALOG = [
        { key: 'like', emoji: '👍' }, { key: 'heart', emoji: '❤️' },
        { key: 'haha', emoji: '😂' }, { key: 'wow', emoji: '😮' },
        { key: 'sad', emoji: '😢' }, { key: 'cry', emoji: '😭' },
        { key: 'party', emoji: '🎉' }
    ];
    let reactionCatalog = [...REACTION_CATALOG];
    const fetchCatalog = async () => {
        try {
            const res = await fetch(`${apiUrl}/reactions`, { headers: apiHeaders() });
            const json = await res.json();
            if (json.code === 1 && Array.isArray(json.data) && json.data.length) {
                reactionCatalog = json.data;
            }
        } catch {}
    };
    fetchCatalog();

    const generateIconSVG = () => {
        return `<svg viewBox="0 0 512 512"xmlns="http://www.w3.org/2000/svg"class="is-badge icon"><path d="m512 268c0 17.9-4.3 34.5-12.9 49.7s-20.1 27.1-34.6 35.4c.4 2.7.6 6.9.6 12.6 0 27.1-9.1 50.1-27.1 69.1-18.1 19.1-39.9 28.6-65.4 28.6-11.4 0-22.3-2.1-32.6-6.3-8 16.4-19.5 29.6-34.6 39.7-15 10.2-31.5 15.2-49.4 15.2-18.3 0-34.9-4.9-49.7-14.9-14.9-9.9-26.3-23.2-34.3-40-10.3 4.2-21.1 6.3-32.6 6.3-25.5 0-47.4-9.5-65.7-28.6-18.3-19-27.4-42.1-27.4-69.1 0-3 .4-7.2 1.1-12.6-14.5-8.4-26-20.2-34.6-35.4-8.5-15.2-12.8-31.8-12.8-49.7 0-19 4.8-36.5 14.3-52.3s22.3-27.5 38.3-35.1c-4.2-11.4-6.3-22.9-6.3-34.3 0-27 9.1-50.1 27.4-69.1s40.2-28.6 65.7-28.6c11.4 0 22.3 2.1 32.6 6.3 8-16.4 19.5-29.6 34.6-39.7 15-10.1 31.5-15.2 49.4-15.2s34.4 5.1 49.4 15.1c15 10.1 26.6 23.3 34.6 39.7 10.3-4.2 21.1-6.3 32.6-6.3 25.5 0 47.3 9.5 65.4 28.6s27.1 42.1 27.1 69.1c0 12.6-1.9 24-5.7 34.3 16 7.6 28.8 19.3 38.3 35.1 9.5 15.9 14.3 33.4 14.3 52.4zm-266.9 77.1 105.7-158.3c2.7-4.2 3.5-8.8 2.6-13.7-1-4.9-3.5-8.8-7.7-11.4-4.2-2.7-8.8-3.6-13.7-2.9-5 .8-9 3.2-12 7.4l-93.1 140-42.9-42.8c-3.8-3.8-8.2-5.6-13.1-5.4-5 .2-9.3 2-13.1 5.4-3.4 3.4-5.1 7.7-5.1 12.9 0 5.1 1.7 9.4 5.1 12.9l58.9 58.9 2.9 2.3c3.4 2.3 6.9 3.4 10.3 3.4 6.7-.1 11.8-2.9 15.2-8.7z"></path></svg>`;
    };

    // HTML 转义：用于把 API 字段安全写入 innerHTML（防存储型 XSS）
    const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    // API 的 id 只用于 DOM id / label for 等属性时，先归一化成安全字符集，
    // 避免 id 里带引号等字符被拼进 HTML 属性（纵深防御；真实 id 是 UUID）。
    const safeDomId = (id) => 't-' + String(id).replace(/[^A-Za-z0-9_-]/g, '-');

    // 兼容秒级/毫秒级时间戳与 ISO 字符串：Number() 为 NaN 时回退给 Date 自己解析
    const toDate = (time) => {
        let ts = Number(time);
        if (!isNaN(ts) && ts > 0 && ts < 1e12) ts *= 1000;
        return isNaN(ts) ? new Date(time) : new Date(ts);
    };
    const pad = (n) => n.toString().padStart(2, '0');
    const formatTime = (time) => {
        const d = toDate(time);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const dayKeyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    // 时间线按天分组：今天 / 昨天 / M月D日（跨年补年份）
    const dayLabelOf = (d) => {
        const now = new Date();
        const key = dayKeyOf(d);
        if (key === dayKeyOf(now)) return '今天';
        if (key === dayKeyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return '昨天';
        const md = `${d.getMonth() + 1}月${d.getDate()}日`;
        return d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()}年${md}`;
    };

    // =============== 列表状态：骨架屏 / 空态 / 错误态 ===============
    const renderSkeleton = () => {
        talkContainer.innerHTML = `
            <p class="sr-only" role="status">正在加载动态…</p>
            ${[0, 1, 2].map(() => `
                <div class="talk_item talk_skeleton" aria-hidden="true">
                    <div class="talk_meta">
                        <span class="sk-avatar"></span>
                        <span class="sk-lines">
                            <i class="sk-line sk-w40"></i>
                            <i class="sk-line sk-w20"></i>
                        </span>
                    </div>
                    <div class="sk-body">
                        <i class="sk-line"></i>
                        <i class="sk-line"></i>
                        <i class="sk-line"></i>
                        <i class="sk-line sk-w60"></i>
                    </div>
                    <div class="sk-bottom">
                        <i class="sk-pill"></i>
                        <span class="sk-actions"><i class="sk-dot"></i><i class="sk-dot"></i></span>
                    </div>
                </div>`).join('')}`;
    };

    const renderEmpty = () => {
        talkContainer.innerHTML = `
            <div class="talk_state">
                <p>${PAGE === 1 ? '还没有动态' : '这一页没有动态'}</p>
                <a class="talk_state-link" href="${FULL_SITE_URL}" target="_blank" rel="noopener">去动态站看看</a>
            </div>`;
    };

    const renderError = () => {
        talkContainer.innerHTML = `
            <div class="talk_state" role="alert">
                <p>动态加载失败，请稍后重试</p>
                <button type="button" class="talk_retry">重新加载</button>
            </div>`;
        talkContainer.querySelector('.talk_retry')?.addEventListener('click', () => {
            renderSkeleton();
            fetchAndRenderTalks();
        });
    };

    const fetchAndRenderTalks = () => {
        const url = `${apiUrl}/echo/page`;
        fetch(url, {
            method: 'POST',
            headers: apiHeaders(),
            body: JSON.stringify({ page: PAGE, pageSize: PAGE_SIZE })
        })
        .then(res => res.json())
        .then(data => {
            if (data.code === 1 && data.data && Array.isArray(data.data.items)) {
                if (!data.data.items.length) { renderEmpty(); return; }
                renderTalksList(data.data.items);
            } else {
                renderError();
            }
        })
        .catch(err => {
            console.error('Error fetching:', err);
            renderError();
        });
    };

    // 折叠校准：用「夹紧前后高度差」判断溢出（-webkit-box 的 scrollHeight 不可信）。
    // 双向：真溢出才显示「展开」，没溢出就撤掉；用户手动展开的不动。
    const syncClamp = () => {
        talkContainer.querySelectorAll('.talk_text').forEach(wrap => {
            const btn = wrap.parentElement.querySelector('.toggle-more');
            const body = wrap.querySelector('.talk_content_text');
            if (!btn || !body) return;
            if (btn.dataset.expanded === 'true') return;
            wrap.classList.remove('is-clamped');
            const natural = body.getBoundingClientRect().height;
            wrap.classList.add('is-clamped');
            const clamped = body.getBoundingClientRect().height;
            const overflow = natural > clamped + 1;
            wrap.classList.toggle('is-clamped', overflow);
            btn.hidden = !overflow;
            if (!overflow) {
                btn.dataset.expanded = 'false';
                btn.textContent = '展开';
                btn.setAttribute('aria-expanded', 'false');
            }
        });
    };

    // 首次渲染时容器宽度/字体可能还没就绪，量出来的溢出不可信（实测真实页面会误判成全部溢出），
    // 所以除了事件触发，再按时间重试几次，并在用户按下/聚焦前同步校准一次。
    // syncClamp 是幂等的，尺寸变化触发的重校准会自然收敛，不会死循环。
    let clampSyncTimer = 0;
    const scheduleClampSync = () => {
        clearTimeout(clampSyncTimer);
        clampSyncTimer = setTimeout(syncClamp, 120);
    };
    document.fonts?.ready?.then(scheduleClampSync);
    window.addEventListener('load', scheduleClampSync);
    window.addEventListener('resize', scheduleClampSync);
    if (typeof ResizeObserver === 'function') {
        new ResizeObserver(scheduleClampSync).observe(talkContainer);
    }
    // 渲染完成后再按时间重试几次：真实页面里容器宽度可能要等主题样式与字体稳定后才最终确定
    const scheduleClampRetries = () => [150, 600, 1500, 3000].forEach(ms => setTimeout(scheduleClampSync, ms));

    // 用户要点击「展开」前布局必然已稳定，这里直接同步校准，避免点到一个没反应的按钮
    let lastSyncAt = 0;
    const syncBeforeAction = () => {
        const now = Date.now();
        if (now - lastSyncAt < 200) return;
        lastSyncAt = now;
        syncClamp();
    };
    talkContainer.addEventListener('pointerdown', syncBeforeAction, true);
    talkContainer.addEventListener('focusin', syncBeforeAction, true);

    // 按天分组渲染：section.talk_day > h2.talk_day-label + ol.talk_list > li.talk_item
    // 用 Map 聚合，API 返回的顺序不保证同一天连续（置顶说说等），避免出现两个同名分组
    const renderTalksList = (list) => {
        talkContainer.innerHTML = '';
        const frag = document.createDocumentFragment();
        const groups = new Map();
        list.forEach((item, index) => {
            // 如果 item.id 无效，用 index 兜底
            const safeId = (item.id != null && item.id !== '') ? String(item.id) : `fallback-${index}`;
            const talk = formatTalk({ ...item, id: safeId }); // 注入安全 ID
            let group = groups.get(talk.dayKey);
            if (!group) {
                const section = document.createElement('section');
                section.className = 'talk_day';
                const label = document.createElement('h2');
                label.className = 'talk_day-label';
                label.textContent = talk.dayLabel;
                const ol = document.createElement('ol');
                ol.className = 'talk_list';
                section.append(label, ol);
                frag.appendChild(section);
                group = { ol };
                groups.set(talk.dayKey, group);
            }
            group.ol.appendChild(generateTalkElement(talk));
        });
        talkContainer.appendChild(frag);
        syncClamp();
        requestAnimationFrame(syncClamp);
        scheduleClampSync();
        scheduleClampRetries();
    };

    const formatTalk = (item) => {
        const created = toDate(item.created_at);
        // 交给 renderMarkdown 处理原始 markdown（链接协议白名单 + XSS 净化统一在内部完成）
        const textHtml = renderMarkdown(item.content || '');
        const media = [];

        if (Array.isArray(item.images) && item.images.length > 0) {
            const imgDiv = document.createElement('div');
            const count = item.images.length;
            const countClass = count <= 3 ? count : (count === 4 ? 4 : '4plus');
            imgDiv.className = `zone_imgbox talk-images-${countClass}`;
            item.images.forEach(img => {
                const link = document.createElement('a');
                link.href = apiUrl + img.image_url + "?fmt=webp&q=75";
                link.setAttribute('data-fancybox', 'gallery');
                link.className = 'fancybox';
                const imgTag = document.createElement('img');
                imgTag.src = apiUrl + img.image_url + "?fmt=webp&q=75";
                imgTag.alt = img.alt || '';
                imgTag.loading = 'lazy';
                link.appendChild(imgTag);
                imgDiv.appendChild(link);
            });
            media.push(imgDiv);
        }

        if (['WEBSITE', 'GITHUBPROJ'].includes(item.extension_type)) {
            let siteUrl = '', title = '';
            let extBackClass = 'ext-back-website';

            try {
                const extObj = typeof item.extension === 'string' ? JSON.parse(item.extension) : item.extension;
                siteUrl = extObj.site || extObj.url || item.extension;
                title = extObj.title || siteUrl;
            } catch {
                siteUrl = item.extension;
                title = siteUrl;
            }

            if (item.extension_type === 'GITHUBPROJ') {
                extBackClass = 'ext-back-github';
                const match = siteUrl.match(/^https?:\/\/github\.com\/[^/]+\/([^/?#]+)/i);
                if (match) title = match[1];
                else {
                    try {
                        const parts = new URL(siteUrl).pathname.split('/').filter(Boolean);
                        title = parts.pop() || siteUrl;
                    } catch {}
                }
            }

            // 安全：只允许 http/https，转义所有插值，防止存储型 XSS
            if (!/^https?:\/\//i.test(String(siteUrl))) siteUrl = '#';
            const safeSiteUrl = escapeHtml(String(siteUrl));
            const safeTitle = escapeHtml(String(title || siteUrl));

            media.push(htmlToFragment(`
                <div class="shuoshuo-external-link">
                    <a class="external-link" href="${safeSiteUrl}" target="_blank" rel="nofollow noopener">
                        <div class="external-link-left ${extBackClass}"></div>
                        <div class="external-link-right">
                            <div class="external-link-title">${safeTitle}</div>
                            <div class="external-link-hint">点击跳转<i class="fa-solid fa-angle-right"></i></div>
                        </div>
                    </a>
                </div>`));
        }

        if (item.extension_type === 'MUSIC' && item.extension) {
            const link = item.extension;
            let server = '';
            if (link.includes('music.163.com')) server = 'netease';
            else if (link.includes('y.qq.com')) server = 'tencent';
            const idMatch = link.match(/id=(\d+)/);
            const id = idMatch ? idMatch[1] : '';
            if (server && id) {
                media.push(htmlToFragment(`<meting-js server="${server}" type="song" id="${id}" api="${apiUrl}/meting/api?server=:server&type=:type&id=:id&auth=:auth&r=:r"></meting-js>`));
            }
        }

        if (item.extension_type === 'VIDEO' && item.extension) {
            const video = String(item.extension).trim();
            // 白名单校验，防止把任意字符串拼进 iframe 属性/URL
            if (/^BV[0-9A-Za-z]+$/.test(video)) {
                const bilibiliUrl = `https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=${video}&as_wide=1&high_quality=1&danmaku=0`;
                media.push(htmlToFragment(`
                    <div class="talk-video-wrap">
                        <iframe src="${bilibiliUrl}"
                                title="哔哩哔哩视频"
                                frameborder="no"
                                allowfullscreen="true"
                                loading="lazy"></iframe>
                    </div>`));
            } else if (/^[A-Za-z0-9_-]{11}$/.test(video)) {
                const youtubeUrl = `https://www.youtube.com/embed/${video}`;
                media.push(htmlToFragment(`
                    <div class="talk-video-wrap">
                        <iframe src="${youtubeUrl}"
                                title="YouTube video player"
                                frameborder="0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                loading="lazy"
                                allowfullscreen></iframe>
                    </div>`));
            }
        }

        return {
            textHtml,
            media,
            user: item.username || '匿名',
            avatar: DEFAULT_AVATAR,
            dayKey: dayKeyOf(created),
            dayLabel: dayLabelOf(created),
            timeLabel: `${pad(created.getHours())}:${pad(created.getMinutes())}`,
            absolute: formatTime(item.created_at),
            iso: isNaN(created.getTime()) ? '' : created.toISOString(),
            tags: Array.isArray(item.tags) && item.tags.length ? item.tags.map(t => t.name) : [],
            id: item.id,
            reactions: Array.isArray(item.reactions) ? item.reactions.map(r => ({ ...r })) : [],
        };
    };

    // 把受控 HTML 字符串转成可插入的片段（template 不执行脚本）
    const htmlToFragment = (html) => {
        const tpl = document.createElement('template');
        tpl.innerHTML = String(html).trim();
        return tpl.content;
    };

    // =============== 安全 Markdown 渲染函数（带 CDN 降级）===============
    // 安全的 link href：仅允许 http/https，其余降级为 '#'
    const safeHref = (url) => (/^https?:\/\//i.test(String(url)) ? escapeHtml(String(url)) : '#');

    // 降级渲染：完全自转义，不依赖任何 CDN；输入为原始 markdown。
    // 流程：先转义全部 HTML 特殊字符 → 再在转义后的文本上套用白名单标记。
    function fallbackMarkdown(md) {
        const text = String(md)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        // 链接（URL 已在 text 中被转义，再经 safeHref 白名单校验）
        return text
            // 标准 markdown 链接：仅 http(s) 生成可点击链接
            .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, (m, label, url) => {
                const href = safeHref(url.replace(/&amp;/g, '&'));
                return `<a href="${href}" target="_blank" rel="nofollow noopener">${label}</a>`;
            })
            // 非 http(s) 链接：去掉链接语法，保留标签文字（防 javascript:/data: 注入）
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
            .replace(/~~(.+?)~~/g, '<del>$1</del>')
            .replace(/^\s*- \[ \]/gm, '⚪')
            .replace(/^\s*- \[x\]/gm, '⚫')
            .replace(/\n/g, '<br>');
    }

    function renderMarkdown(md) {
        if (!md || typeof md !== 'string') return '';
        const hasPurify = typeof DOMPurify !== 'undefined' && DOMPurify && typeof DOMPurify.sanitize === 'function';
        const hasMarked = typeof marked !== 'undefined' && marked && typeof marked.parse === 'function';
        // DOMPurify 缺失时绝不使用 marked 的未净化输出（否则存储型 XSS）
        if (hasMarked && hasPurify) {
            let raw = md.replace(/- \[ \]/g, '⚪').replace(/- \[x\]/g, '⚫');
            return DOMPurify.sanitize(marked.parse(raw, { gfm: true, breaks: true }), {
                ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'del', 'a', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li'],
                ALLOWED_ATTR: ['href', 'target', 'rel']
            });
        }
        if (!renderMarkdown.warned) { // 30 条说说只提示一次
            renderMarkdown.warned = true;
            console.warn('[dynamic] marked/DOMPurify 未加载，使用安全降级渲染');
        }
        return fallbackMarkdown(md);
    }
    // ===================================================

    const generateTalkElement = (item) => {
        const talkItem = document.createElement('li');
        talkItem.className = 'talk_item';

        // --- 头部：头像 + 用户名 + 时间 ---
        const talkMeta = document.createElement('div');
        talkMeta.className = 'talk_meta';
        const avatar = document.createElement('img');
        avatar.className = 'no-lightbox avatar';
        avatar.src = item.avatar;
        avatar.alt = ''; // 装饰性头像，用户名已由相邻文本读出

        const info = document.createElement('div');
        info.className = 'info';
        const nick = document.createElement('span');
        nick.className = 'talk_nick';
        // 用户名用 textContent（防 XSS），徽标是常量 SVG（安全）单独追加
        const nickName = document.createElement('span');
        nickName.className = 'talk_nick-name';
        nickName.textContent = item.user;
        nick.appendChild(nickName);
        const badgeWrap = document.createElement('span');
        badgeWrap.className = 'badge-wrap';
        badgeWrap.innerHTML = generateIconSVG();
        nick.appendChild(badgeWrap);
        const date = document.createElement('time');
        date.className = 'talk_date';
        date.textContent = item.timeLabel; // 日期由分组标题承担，这里只显示时刻
        date.title = item.absolute; // 悬停看完整时间
        if (item.iso) date.dateTime = item.iso;
        info.appendChild(nick);
        info.appendChild(date);
        talkMeta.appendChild(avatar);
        talkMeta.appendChild(info);

        // --- 内容区：正文可折叠，图片/外链/视频始终显示 ---
        const talkContent = document.createElement('div');
        talkContent.className = 'talk_content';

        const textWrap = document.createElement('div');
        textWrap.className = 'talk_text';
        textWrap.id = `talk-text-${safeDomId(item.id)}`;
        const textBody = document.createElement('div');
        textBody.className = 'talk_content_text';
        textBody.innerHTML = item.textHtml; // 已由 renderMarkdown 净化
        textWrap.appendChild(textBody);
        talkContent.appendChild(textWrap);

        // 折叠按钮与渐隐始终在 DOM 里，是否启用由 syncClamp 按实测溢出决定
        textWrap.classList.add('is-clamped');
        const fade = document.createElement('span');
        fade.className = 'talk_text-fade';
        fade.setAttribute('aria-hidden', 'true');
        textWrap.appendChild(fade);

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'toggle-more';
        toggleBtn.textContent = '展开';
        toggleBtn.dataset.expanded = 'false';
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-controls', textWrap.id);
        toggleBtn.hidden = true;
        talkContent.appendChild(toggleBtn);

        item.media.forEach(node => talkContent.appendChild(node));

        // --- 底部：标签 + 操作按钮 ---
        const talkBottom = document.createElement('div');
        talkBottom.className = 'talk_bottom';

        // 左侧：标签（每个标签独立成片）
        const leftGroup = document.createElement('div');
        leftGroup.className = 'talk_tags';
        item.tags.forEach(name => {
            const tag = document.createElement('span');
            tag.className = 'talk_tag';
            tag.textContent = `#${name}`;
            leftGroup.appendChild(tag);
        });
        talkBottom.appendChild(leftGroup);

        // 右侧：操作按钮
        const rightGroup = document.createElement('div');
        rightGroup.className = 'talk_actions';

        // 😀 Ech0 表情反应触发器（与官方一致：显示最多 3 种 + 总数）
        const reactionTrigger = document.createElement('button');
        reactionTrigger.type = 'button';
        reactionTrigger.className = 'reaction-trigger';
        reactionTrigger.dataset.talkId = item.id;
        reactionTrigger.setAttribute('aria-haspopup', 'true');
        reactionTrigger.setAttribute('aria-expanded', 'false');
        reactionTrigger.setAttribute('aria-label', '添加表情反应');
        // 反应状态存在 DOM 上，避免闭包与重渲染问题
        reactionTrigger._reactions = item.reactions;
        renderReactionTrigger(reactionTrigger);
        rightGroup.appendChild(reactionTrigger);

        // 💬 评论按钮
        const commentBoxId = `comment-box-${safeDomId(item.id)}`;
        const commentLink = document.createElement('button');
        commentLink.type = 'button';
        commentLink.className = 'icon-btn comment-toggle';
        commentLink.dataset.talkId = item.id;
        commentLink.setAttribute('aria-label', '评论');
        commentLink.setAttribute('aria-controls', commentBoxId);
        commentLink.setAttribute('aria-expanded', 'false');
        commentLink.innerHTML = '<i class="fa-regular fa-comment"></i>';
        rightGroup.appendChild(commentLink);

        talkBottom.appendChild(rightGroup);

        // --- Ech0 原生评论容器（初始隐藏，按需加载）---
        const commentBox = document.createElement('div');
        commentBox.className = 'comment-box';
        commentBox.id = commentBoxId;
        commentBox.style.display = 'none';
        commentBox.dataset.loaded = 'false';

        // --- 组装整个 talk item ---
        talkItem.appendChild(talkMeta);
        talkItem.appendChild(talkContent);
        talkItem.appendChild(talkBottom);
        talkItem.appendChild(commentBox);

        return talkItem;
    };

    // ============ Ech0 原生评论 ============
    const commentNickKey = 'ech0_comment_nick';
    const getCommentNick = () => {
        try { return localStorage.getItem(commentNickKey) || ''; } catch { return ''; }
    };
    const saveCommentNick = (nick) => {
        try { localStorage.setItem(commentNickKey, nick); } catch {}
    };

    // 拉取评论：GET /api/comments?echo_id=xxx
    const fetchComments = async (talkId) => {
        const res = await fetch(`${apiUrl}/comments?echo_id=${encodeURIComponent(talkId)}&_t=${Date.now()}`);
        const json = await res.json();
        return json.code === 1 && Array.isArray(json.data) ? json.data : [];
    };

    // 获取表单 token：GET /api/comments/form（加时间戳防缓存，token 有时效）
    const fetchFormMeta = async () => {
        const res = await fetch(`${apiUrl}/comments/form?_t=${Date.now()}`);
        const json = await res.json();
        return json.code === 1 && json.data ? json.data : null;
    };

    const renderCommentList = (box, list) => {
        let listEl = box.querySelector('.comment-list');
        if (!listEl) {
            listEl = document.createElement('div');
            listEl.className = 'comment-list';
            box.insertBefore(listEl, box.firstChild);
        }
        listEl.innerHTML = '';
        if (!list.length) {
            const empty = document.createElement('div');
            empty.className = 'comment-empty';
            empty.textContent = '还没有评论，来抢沙发吧～';
            listEl.appendChild(empty);
            return;
        }
        list.forEach(c => {
            const item = document.createElement('div');
            item.className = 'comment-item';

            const avatar = document.createElement('img');
            avatar.className = 'comment-avatar';
            avatar.alt = '';
            avatar.src = DEFAULT_AVATAR;

            const body = document.createElement('div');
            body.className = 'comment-body';

            const head = document.createElement('div');
            head.className = 'comment-head';
            const nick = document.createElement('span');
            nick.className = 'comment-nick';
            if (c.website && /^https?:\/\//i.test(c.website)) {
                const a = document.createElement('a');
                a.href = c.website;
                a.target = '_blank';
                a.rel = 'nofollow noopener';
                a.textContent = c.nickname || '匿名';
                nick.appendChild(a);
            } else {
                nick.textContent = c.nickname || '匿名';
            }
            const time = document.createElement('span');
            time.className = 'comment-time';
            time.textContent = formatTime(c.created_at);
            head.appendChild(nick);
            head.appendChild(time);

            const text = document.createElement('p');
            text.className = 'comment-text';
            // Ech0 评论是纯文本，用 textContent 防 XSS；仅把换行转 <br>
            const lines = String(c.content || '').split('\n');
            lines.forEach((line, i) => {
                if (i) text.appendChild(document.createElement('br'));
                text.appendChild(document.createTextNode(line));
            });

            body.appendChild(head);
            body.appendChild(text);
            item.appendChild(avatar);
            item.appendChild(body);
            listEl.appendChild(item);
        });
    };

    // 加载评论区（首次展开时调用）
    const loadCommentBox = async (talkId, box) => {
        box.innerHTML = '<div class="comment-loading">评论加载中…</div>';
        let list = [];
        try {
            list = await fetchComments(talkId);
        } catch (err) {
            console.error('[dynamic] 评论加载失败:', err);
            box.innerHTML = '<div class="comment-empty">评论加载失败，请稍后重试</div>';
            box.dataset.loaded = 'false'; // 允许下次展开时重新拉取
            return;
        }
        box.innerHTML = '';
        renderCommentList(box, list);
        box.dataset.loaded = 'true';

        // 表单：id/for 用归一化后的安全值，talkId 不直接拼进 HTML
        const tid = safeDomId(talkId);
        const form = document.createElement('form');
        form.className = 'comment-form';
        form.innerHTML = `
            <label class="sr-only" for="ech0-nick-${tid}">昵称</label>
            <input id="ech0-nick-${tid}" type="text" name="nickname" placeholder="昵称 *" maxlength="100" required>
            <label class="sr-only" for="ech0-email-${tid}">邮箱</label>
            <input id="ech0-email-${tid}" type="email" name="email" placeholder="邮箱 *（不公开）" maxlength="255" required>
            <label class="sr-only" for="ech0-web-${tid}">网站</label>
            <input id="ech0-web-${tid}" type="text" name="website" placeholder="网站（选填）" maxlength="255">
            <label class="sr-only" for="ech0-content-${tid}">评论内容</label>
            <textarea id="ech0-content-${tid}" name="content" placeholder="说点什么…" maxlength="200" required></textarea>
            <input type="text" name="hp_field" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
            <button type="submit" class="comment-submit">发表评论</button>
        `;
        const nickInput = form.querySelector('[name=nickname]');
        nickInput.value = getCommentNick();
        box.appendChild(form);

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = form.querySelector('.comment-submit');
            const content = form.querySelector('[name=content]').value.trim();
            if (!content) return;
            submitBtn.disabled = true;
            submitBtn.textContent = '发表中…';
            try {
                // 表单 token 有时效，提交前重新取；并满足服务端 min_submit_ms（token 签发后需停留 2 秒）
                const meta = await fetchFormMeta();
                if (!meta || !meta.form_token) throw new Error('无法获取评论表单令牌');
                const minSubmitMs = Number(meta.min_submit_ms) || 0;
                await new Promise(r => setTimeout(r, minSubmitMs + 100));
                const payload = {
                    echo_id: talkId,
                    content,
                    form_token: meta.form_token,
                    nickname: nickInput.value.trim(),
                    email: form.querySelector('[name=email]').value.trim(),
                    website: form.querySelector('[name=website]').value.trim(),
                    hp_field: form.querySelector('[name=hp_field]').value
                };
                const res = await fetch(`${apiUrl}/comments`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const json = await res.json();
                if (json.code === 1) {
                    saveCommentNick(payload.nickname);
                    form.querySelector('[name=content]').value = '';
                    const updated = await fetchComments(talkId);
                    renderCommentList(box, updated);
                    // Ech0 默认开启审核：新建评论为 pending，不在公开列表中，需提示等待审核
                    const needsReview = json.data && json.data.status === 'pending';
                    if (typeof btf !== 'undefined' && btf.snackbarShow) {
                        btf.snackbarShow(needsReview ? '评论已提交，待博主审核后可见' : '评论发表成功');
                    }
                } else {
                    throw new Error(json.msg || '评论发表失败');
                }
            } catch (err) {
                console.error('[dynamic] 评论发表失败:', err);
                if (typeof btf !== 'undefined' && btf.snackbarShow) {
                    btf.snackbarShow('评论发表失败：' + (err.message || '请稍后重试'));
                }
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = '发表评论';
            }
        });
    };

    const goComment = (talkId) => {
        const commentBox = document.getElementById(`comment-box-${safeDomId(talkId)}`);
        if (!commentBox) return;
        const commentBtn = document.querySelector(`.comment-toggle[data-talk-id="${CSS.escape(String(talkId))}"]`);
        const isHidden = commentBox.style.display === 'none' || !commentBox.style.display;

        if (isHidden) {
            commentBox.style.display = 'block';
            if (commentBtn) commentBtn.setAttribute('aria-expanded', 'true');
            // loaded 由 loadCommentBox 成功后置位，失败时保持 false 以便下次展开重试
            if (commentBox.dataset.loaded !== 'true') {
                loadCommentBox(talkId, commentBox);
            }
        } else {
            commentBox.style.display = 'none';
            if (commentBtn) commentBtn.setAttribute('aria-expanded', 'false');
        }
    };

// === Ech0 表情反应（与官方 TheEchoReactions 一致）===
const reactionLabel = (key) => ({
    like: '赞', heart: '喜欢', haha: '哈哈', wow: '哇', sad: '难过', cry: '哭', party: '庆祝'
}[key] || key);

// 渲染触发器：最多的 3 种 emoji + 总数（>99 显示 99+），无反应时显示笑脸图标
const renderReactionTrigger = (trigger) => {
    const items = trigger._reactions || [];
    const total = items.reduce((s, r) => s + (r.count || 0), 0);
    trigger.innerHTML = '';
    trigger.classList.toggle('reaction-trigger--with-count', total > 0);
    if (total > 0) {
        const order = new Map(reactionCatalog.map((c, i) => [c.key, i]));
        const top = [...items].sort((a, b) => ((b.count || 0) - (a.count || 0)) || ((order.get(a.key) ?? 0) - (order.get(b.key) ?? 0))).slice(0, 3);
        top.forEach(r => {
            const span = document.createElement('span');
            span.className = 'reaction-trigger-emoji';
            span.textContent = r.emoji || reactionCatalog.find(c => c.key === r.key)?.emoji || '';
            trigger.appendChild(span);
        });
        const count = document.createElement('span');
        count.className = 'reaction-trigger-count';
        count.textContent = total > 99 ? '99+' : String(total);
        trigger.appendChild(count);
    } else {
        trigger.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" class="reaction-trigger-icon"><path d="M21 12a9 9 0 1 1-9-9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="8.9" cy="10" r="1.35" fill="currentColor"/><circle cx="15.1" cy="10" r="1.35" fill="currentColor"/><path d="M8 13.9a4.7 4.7 0 0 0 8 0" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M19 2.5v5M21.5 5h-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    }
    // 触发器内容变化会改变它的宽度，弹条还开着时需要重新对齐小尾巴
    if (reactionPopTrigger === trigger) placeReactionPop();
};

// 全局唯一的弹出条（teleport 到 body，避免被卡片裁剪）
let reactionPop = null;
let reactionPopTrigger = null;
// 标记"弹条刚由触发器打开"，用于让同一次冒泡的 document click 忽略关闭判断
let reactionJustOpened = false;
const closeReactionPop = () => {
    if (!reactionPop) return;
    reactionPop.remove();
    reactionPop = null;
    if (reactionPopTrigger) {
        reactionPopTrigger.setAttribute('aria-expanded', 'false');
        reactionPopTrigger.innerHTML = '';
        renderReactionTrigger(reactionPopTrigger);
        reactionPopTrigger = null;
    }
};

const placeReactionPop = () => {
    if (!reactionPop || !reactionPopTrigger) return;
    const t = reactionPopTrigger.getBoundingClientRect();
    const bar = reactionPop.querySelector('.reaction-bar');
    if (!bar) return;
    const gap = 14, edge = 8;
    const w = bar.offsetWidth, h = bar.offsetHeight;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const side = (t.top - h - gap < edge) ? 'bottom' : 'top';
    let left = t.left + t.width / 2 - w / 2;
    left = Math.max(edge, Math.min(left, vw - w - edge));
    const top = side === 'top' ? t.top - h - gap : Math.min(t.bottom + gap, vh - h - edge);
    reactionPop.style.left = left + 'px';
    reactionPop.style.top = top + 'px';
    reactionPop.dataset.side = side;
    const tail = reactionPop.querySelector('.reaction-tail');
    if (tail) tail.style.left = (t.left + t.width / 2 - left) + 'px';
};

const openReactionPop = (trigger) => {
    if (reactionPopTrigger === trigger) { closeReactionPop(); return; }
    closeReactionPop();
    reactionPopTrigger = trigger;
    reactionJustOpened = true; // 让紧随其后的 document click 忽略本次事件
    trigger.setAttribute('aria-expanded', 'true');
    trigger.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" class="reaction-trigger-icon"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

    const pop = document.createElement('div');
    pop.className = 'reaction-pop';
    const bar = document.createElement('div');
    bar.className = 'reaction-bar';
    bar.setAttribute('role', 'menu');
    bar.setAttribute('aria-label', '添加表情反应');
    bar.setAttribute('aria-orientation', 'horizontal');

    reactionCatalog.forEach((c, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'reaction-item';
        btn.dataset.emojiKey = c.key;
        // menuitem 不支持 aria-pressed，用 menuitemcheckbox + aria-checked 表达「已反应」
        btn.setAttribute('role', 'menuitemcheckbox');
        btn.setAttribute('aria-label', reactionLabel(c.key));
        btn.title = reactionLabel(c.key);
        btn.tabIndex = i === 0 ? 0 : -1;
        btn.style.setProperty('--i', i);
        const reacted = (trigger._reactions || []).some(r => r.key === c.key && r.reacted);
        btn.setAttribute('aria-checked', reacted ? 'true' : 'false');
        btn.classList.toggle('is-reacted', reacted);
        const count = (trigger._reactions || []).find(r => r.key === c.key)?.count || 0;
        // emoji 用 textContent 写入，避免 API 目录字段注入
        const emojiSpan = document.createElement('span');
        emojiSpan.className = 'reaction-item-emoji';
        emojiSpan.textContent = c.emoji || '';
        btn.appendChild(emojiSpan);
        if (count > 0) {
            const countSpan = document.createElement('span');
            countSpan.className = 'reaction-item-count';
            countSpan.textContent = count > 99 ? '99+' : String(count);
            btn.appendChild(countSpan);
        }
        bar.appendChild(btn);
    });
    const tail = document.createElement('span');
    tail.className = 'reaction-tail';
    bar.appendChild(tail);
    pop.appendChild(bar);
    document.body.appendChild(pop);
    reactionPop = pop;
    placeReactionPop();
    bar.querySelector('.reaction-item')?.focus({ preventScroll: true });
};

// 发送反应（乐观更新 + 失败回滚 + 请求序号防乱序）
const sendReaction = async (trigger, key, sourcePop = null) => {
    const items = trigger._reactions || [];
    const existing = items.find(r => r.key === key);
    const add = !(existing && existing.reacted);
    const snapshot = items.map(r => ({ ...r }));
    const seq = (trigger._reactionSeq || 0) + 1;
    trigger._reactionSeq = seq;

    // 乐观更新
    let next;
    if (add) {
        next = existing
            ? items.map(r => r.key === key ? { ...r, count: r.count + 1, reacted: true } : r)
            : [...items, { key, emoji: reactionCatalog.find(c => c.key === key)?.emoji || '', count: 1, reacted: true }];
    } else {
        next = existing && existing.count > 1
            ? items.map(r => r.key === key ? { ...r, count: r.count - 1, reacted: false } : r)
            : items.filter(r => r.key !== key);
    }
    trigger._reactions = next;
    renderReactionTrigger(trigger);
    if (reactionPopTrigger === trigger) updateReactionPopItems(trigger);

    try {
        const res = await fetch(`${apiUrl}/echo/${encodeURIComponent(trigger.dataset.talkId)}/reactions/${encodeURIComponent(key)}`, {
            method: add ? 'PUT' : 'DELETE',
            headers: apiHeaders()
        });
        const json = await res.json();
        if (json.code === 1 && Array.isArray(json.data)) {
            // 仅接受最新请求的结果，避免乱序响应覆盖新状态
            if (trigger._reactionSeq !== seq) return;
            trigger._reactions = json.data.map(r => ({ ...r }));
            renderReactionTrigger(trigger);
            if (reactionPopTrigger === trigger) updateReactionPopItems(trigger);
            if (add) emitReactionBurst(key, sourcePop || reactionPop);
        } else {
            throw new Error(json.msg || '操作失败');
        }
    } catch (err) {
        console.error('[dynamic] 反应操作失败:', err);
        if (trigger._reactionSeq !== seq) return;
        trigger._reactions = snapshot;
        renderReactionTrigger(trigger);
        if (reactionPopTrigger === trigger) updateReactionPopItems(trigger);
        if (typeof btf !== 'undefined' && btf.snackbarShow) btf.snackbarShow('操作失败，请稍后重试');
    }
};

// 弹出条内计数/选中态更新
const updateReactionPopItems = (trigger) => {
    if (!reactionPop) return;
    reactionPop.querySelectorAll('.reaction-item').forEach(btn => {
        const key = btn.dataset.emojiKey;
        const r = (trigger._reactions || []).find(x => x.key === key);
        const count = r?.count || 0;
        btn.classList.toggle('is-reacted', !!(r && r.reacted));
        btn.setAttribute('aria-checked', r && r.reacted ? 'true' : 'false');
        const badge = btn.querySelector('.reaction-item-count');
        if (count > 0) {
            if (badge) badge.textContent = count > 99 ? '99+' : String(count);
            else {
                const b = document.createElement('span');
                b.className = 'reaction-item-count';
                b.textContent = count > 99 ? '99+' : String(count);
                btn.appendChild(b);
            }
        } else if (badge) badge.remove();
    });
};

// 添加反应时的飘散彩纸（reduced-motion 下关闭）
const emitReactionBurst = (key, pop) => {
    if (!pop || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // key 来自 API 目录，拼进选择器前先转义
    const item = pop.querySelector(`[data-emoji-key="${CSS.escape(String(key))}"]`);
    if (!item) return;
    const emoji = reactionCatalog.find(c => c.key === key)?.emoji || '';
    const bar = pop.querySelector('.reaction-bar');
    if (!bar) return;
    const ir = item.getBoundingClientRect(), br = bar.getBoundingClientRect();
    const ox = ir.left + ir.width / 2 - br.left, oy = ir.top + ir.height / 2 - br.top;
    for (let i = 0; i < 5; i++) {
        const p = document.createElement('span');
        p.className = 'reaction-particle';
        p.textContent = emoji;
        p.style.left = ox + 'px';
        p.style.top = oy + 'px';
        const lane = Math.random() * 2 - 1;
        p.style.setProperty('--x0', (lane * 6) + 'px');
        p.style.setProperty('--drift', (lane * 78) + 'px');
        p.style.setProperty('--rise', 450 * (0.86 + Math.random() * 0.14));
        p.style.setProperty('--scale', 0.78 + Math.random() * 0.27);
        p.style.setProperty('--tilt', ((1 + Math.random() * 3) * (lane < 0 ? -1 : 1)) + 'deg');
        p.style.setProperty('--blur', ((0.18 + Math.random() * 0.12) * 26) + 'px');
        p.style.animationDuration = (1.4 + Math.random() * 0.4) + 's';
        p.style.animationDelay = (i * 0.25) + 's';
        bar.appendChild(p);
        setTimeout(() => p.remove(), 3200);
    }
};

// 点击外部 / Escape / 滚动时关闭
document.addEventListener('click', (e) => {
    if (!reactionPop) return;
    // 刚由触发器打开弹条：本次冒泡事件必须忽略。
    // openReactionPop 会替换触发器 innerHTML，被点击的子节点已脱离 DOM，
    // 此时 reactionPopTrigger.contains(e.target) 为 false，会误判为"点击外部"而立刻关闭。
    if (reactionJustOpened) { reactionJustOpened = false; return; }
    const item = e.target.closest('.reaction-item');
    if (item && reactionPopTrigger) {
        sendReaction(reactionPopTrigger, item.dataset.emojiKey, reactionPop);
        return;
    }
    // 用 composedPath 判断，兼容触发器内容被重建的情况
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    const inPop = reactionPop.contains(e.target) || path.includes(reactionPop);
    const inTrigger = reactionPopTrigger && (reactionPopTrigger.contains(e.target) || path.includes(reactionPopTrigger));
    if (inPop || inTrigger) return;
    closeReactionPop();
});
document.addEventListener('keydown', (e) => {
    if (!reactionPop) return;
    if (e.key === 'Escape') {
        const trigger = reactionPopTrigger; // 先缓存：closeReactionPop 会清空该变量
        closeReactionPop();
        trigger?.focus();
        return;
    }
    // 弹条打开期间，仅当焦点在弹条内才接管方向键；否则不干扰评论框等输入
    if (!reactionPop.contains(document.activeElement)) return;
    const items = [...reactionPop.querySelectorAll('.reaction-item')];
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        let next = idx;
        if (e.key === 'ArrowRight') next = (idx + 1) % items.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length;
        else if (e.key === 'Home') next = 0;
        else next = items.length - 1;
        items.forEach((it, i) => it.tabIndex = i === next ? 0 : -1);
        items[next]?.focus();
    }
});
window.addEventListener('resize', placeReactionPop);
window.addEventListener('scroll', placeReactionPop, true);

    // 绑定事件委托
    talkContainer.addEventListener('click', (e) => {
        const commentBtn = e.target.closest('.comment-toggle');
        if (commentBtn) {
            const talkId = commentBtn.dataset.talkId;
            goComment(talkId);
        }
        const reactionBtn = e.target.closest('.reaction-trigger');
        if (reactionBtn) { openReactionPop(reactionBtn); return; }

        const toggleBtn = e.target.closest('.toggle-more');
        if (toggleBtn) {
            // 折叠只作用于正文，图片/外链/视频始终可见
            const textWrap = toggleBtn.previousElementSibling;
            const expanded = toggleBtn.dataset.expanded === 'true';
            textWrap.classList.toggle('is-clamped', expanded);
            toggleBtn.dataset.expanded = String(!expanded);
            toggleBtn.textContent = expanded ? '展开' : '收起';
            toggleBtn.setAttribute('aria-expanded', String(!expanded));
        }
    });

    renderSkeleton();
    fetchAndRenderTalks();
}



function removeDefaultTwikoo() {
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelector("#page > hr")?.remove();
        document.querySelector("#post-comment")?.remove();
    });
}

renderTalks();
removeDefaultTwikoo();
