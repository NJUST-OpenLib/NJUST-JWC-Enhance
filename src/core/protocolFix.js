    // ==================== HTTPS 混合内容兼容 ====================
    /**
     * 本科教务页面在 HTTPS 下仍把部分 AJAX / 表单地址硬编码为
     * http://bkjw.njust.edu.cn:80/njlgdx/...，浏览器会按混合内容拦截；
     * 即使不拦截，POST 跟随 302 回 HTTPS 后也会变成 GET，丢失参数。
     *
     * 在 HTTPS 的 bkjw 页面内，把指向同一主机的 HTTP 地址升级为 HTTPS；
     * 其他域名与端口（如 :8080）保持不变。
     */
    const BJKW_HTTPS_ORIGIN = 'https://bkjw.njust.edu.cn';
    const BJKW_HTTP_URL_RE = /^http:\/\/bkjw\.njust\.edu\.cn(?::80)?(?=[/?#]|$)/i;

    function upgradeBkjwUrl(url) {
        if (typeof url !== 'string') return url;
        return url.replace(BJKW_HTTP_URL_RE, BJKW_HTTPS_ORIGIN);
    }

    function getPageWindow() {
        try {
            return (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
        } catch (e) {
            return window;
        }
    }

    function installBkjwHttpsFix() {
        try {
            const page = getPageWindow();
            const loc = page.location;
            if (!loc || loc.protocol !== 'https:' || loc.hostname !== 'bkjw.njust.edu.cn') return;

            // 页面自己的 jQuery（$.post / $.get / $.ajax）在发请求前统一升级地址
            let prefilterInstalled = false;
            const installPrefilter = () => {
                if (prefilterInstalled) return true;
                try {
                    const jq = page.jQuery || page.$;
                    if (!jq || typeof jq.ajaxPrefilter !== 'function') return false;
                    if (page.__njustBkjwHttpsPrefilter) {
                        prefilterInstalled = true;
                        return true;
                    }
                    jq.ajaxPrefilter(function (options) {
                        if (options && typeof options.url === 'string') {
                            options.url = upgradeBkjwUrl(options.url);
                        }
                    });
                    prefilterInstalled = true;
                    try { page.__njustBkjwHttpsPrefilter = true; } catch (e) { /* 仅用于避免重复安装 */ }
                    return true;
                } catch (e) {
                    return false;
                }
            };

            if (!installPrefilter()) {
                // 脚本管理器提前注入时页面 jQuery 可能还没加载，短暂重试
                let tries = 0;
                const timer = setInterval(() => {
                    if (installPrefilter() || ++tries >= 50) clearInterval(timer);
                }, 100);
            }

            // 页面内的 <form action="http://bkjw..."> 一并升级，避免提交被 302 改写成 GET
            const upgradeForms = () => {
                try {
                    document.querySelectorAll('form[action]').forEach(form => {
                        const action = form.getAttribute('action');
                        const upgraded = upgradeBkjwUrl(action);
                        if (upgraded !== action) form.setAttribute('action', upgraded);
                    });
                } catch (e) {
                    // 单个表单处理失败不影响页面
                }
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', upgradeForms, { once: true });
            } else {
                upgradeForms();
            }

            // 动态插入的表单同样处理
            document.addEventListener('submit', event => {
                const form = event.target;
                if (!form || form.tagName !== 'FORM' || !form.action) return;
                const upgraded = upgradeBkjwUrl(form.action);
                if (upgraded !== form.action) form.action = upgraded;
            }, true);
        } catch (e) {
            // 兼容补丁失败不能影响脚本其余功能
        }
    }

    installBkjwHttpsFix();
