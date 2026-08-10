/**
 * 主应用：路由、页面切换、全局状态、快捷键
 */

const App = {
    currentPage: 'home',
    pages: ['home', 'map', 'data', 'settings'],

    /**
     * 初始化应用
     */
    init() {
        this.initNavigation();
        this.initShortcuts();
        this.switchPage('home');
        console.log('[App] 应用初始化完成');
    },

    /**
     * 初始化导航
     */
    initNavigation() {
        const navItems = document.querySelectorAll('.nav-item');
        navItems.forEach(item => {
            item.addEventListener('click', () => {
                const page = item.dataset.page;
                this.switchPage(page);
            });
        });

        // 点击遮罩关闭弹窗
        const overlay = document.getElementById('modal-overlay');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    UI.closeModal();
                }
            });
        }
    },

    /**
     * 初始化快捷键
     */
    initShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Cmd + 数字 切换页面
            if (e.metaKey && e.key >= '1' && e.key <= '4') {
                e.preventDefault();
                const index = parseInt(e.key) - 1;
                if (this.pages[index]) {
                    this.switchPage(this.pages[index]);
                }
            }

            // ESC 关闭弹窗
            if (e.key === 'Escape') {
                UI.closeModal();
            }
        });
    },

    /**
     * 切换页面
     * @param {string} pageName - 页面名称
     * @param {object} params - 页面参数
     */
    switchPage(pageName, params = null) {
        if (!this.pages.includes(pageName)) {
            console.warn('[App] 未知页面:', pageName);
            return;
        }

        // 更新导航高亮
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.page === pageName);
        });

        // 更新页面显示
        document.querySelectorAll('.page').forEach(page => {
            page.classList.remove('active');
        });
        const targetPage = document.getElementById('page-' + pageName);
        if (targetPage) {
            targetPage.classList.add('active');
        }

        this.currentPage = pageName;
        console.log('[App] 切换到页面:', pageName, params || '');

        // 触发页面初始化回调
        const pageModules = {
            home: HomePage,
            map: MapPage,
            data: DataPage,
            settings: SettingsPage
        };

        const pageModule = pageModules[pageName];
        if (pageModule && typeof pageModule.onShow === 'function') {
            pageModule.onShow(params);
        }
    }
};

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
