/**
 * UI 工具组件：弹窗、Toast、确认框等
 */

const UI = {
    /**
     * 显示 Toast 提示
     * @param {string} message - 提示消息
     * @param {string} type - 类型：success/error/warning/info
     * @param {number} duration - 持续时间（毫秒）
     */
    toast(message, type = 'info', duration = 2500) {
        const toast = document.getElementById('toast');
        if (!toast) return;

        toast.textContent = message;
        toast.className = 'toast show ' + type;

        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.className = 'toast';
        }, duration);
    },

    /**
     * 显示确认弹窗
     * @param {string} title - 标题
     * @param {string} message - 内容
     * @param {Function} onConfirm - 确认回调
     * @param {Function} onCancel - 取消回调
     */
    confirm(title, message, onConfirm, onCancel) {
        const overlay = document.getElementById('modal-overlay');
        const modalTitle = document.getElementById('modal-title');
        const modalBody = document.getElementById('modal-body');
        const modalFooter = document.getElementById('modal-footer');

        modalTitle.textContent = title;
        modalBody.innerHTML = `<p>${message}</p>`;
        modalFooter.innerHTML = `
            <button class="btn btn-secondary" id="modal-cancel">取消</button>
            <button class="btn btn-danger" id="modal-confirm">确认</button>
        `;

        overlay.classList.add('show');

        document.getElementById('modal-cancel').onclick = () => {
            this.closeModal();
            if (onCancel) onCancel();
        };

        document.getElementById('modal-confirm').onclick = () => {
            this.closeModal();
            if (onConfirm) onConfirm();
        };
    },

    /**
     * 显示普通弹窗
     * @param {string} title - 标题
     * @param {string} content - 内容（HTML）
     * @param {Array} buttons - 按钮数组 [{text, type, onClick}]
     */
    modal(title, content, buttons = []) {
        const overlay = document.getElementById('modal-overlay');
        const modalTitle = document.getElementById('modal-title');
        const modalBody = document.getElementById('modal-body');
        const modalFooter = document.getElementById('modal-footer');

        modalTitle.textContent = title;
        modalBody.innerHTML = content;

        if (buttons.length === 0) {
            buttons = [{ text: '确定', type: 'primary', onClick: () => this.closeModal() }];
        }

        modalFooter.innerHTML = buttons.map((btn, i) => 
            `<button class="btn btn-${btn.type || 'secondary'}" data-btn-index="${i}">${btn.text}</button>`
        ).join('');

        modalFooter.querySelectorAll('button').forEach((btn, i) => {
            btn.onclick = () => {
                if (buttons[i].onClick) {
                    buttons[i].onClick();
                } else {
                    this.closeModal();
                }
            };
        });

        overlay.classList.add('show');
    },

    /**
     * 关闭弹窗
     */
    closeModal() {
        const overlay = document.getElementById('modal-overlay');
        if (overlay) {
            overlay.classList.remove('show');
        }
    }
};
