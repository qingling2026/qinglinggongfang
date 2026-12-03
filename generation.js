export class GenerationQueue {
    constructor(generate, stop, busy = () => false) {
        this.generate = generate;
        this.stop = stop;
        this.busy = busy;
        this.jobs = new Map();
        this.active = null;
        this.tail = Promise.resolve();
    }

    run(id, prompt) {
        if (this.jobs.has(id)) return Promise.reject(new Error('重复的生成请求'));
        if (this.jobs.size >= 32) return Promise.reject(new Error('等待任务过多，请稍后再试'));
        const job = { id, prompt, cancelled: false, controller: new AbortController() };
        const result = new Promise((resolve, reject) => Object.assign(job, { resolve, reject }));
        this.jobs.set(id, job);
        this.tail = this.tail.catch(() => {}).then(async () => {
            if (job.cancelled) return;
            if (this.busy()) {
                job.reject(new Error('酒馆正在进行其他生成，请完成或停止后重试'));
                this.jobs.delete(id);
                return;
            }
            this.active = job;
            try {
                const text = await this.generate(prompt, job.controller.signal);
                if (!job.cancelled) job.resolve(String(text || ''));
            } catch (error) {
                if (!job.cancelled) job.reject(error);
            } finally {
                if (this.active === job) this.active = null;
                this.jobs.delete(id);
            }
        });
        return result;
    }

    cancel(id) {
        const job = this.jobs.get(id);
        if (!job || job.cancelled) return;
        job.cancelled = true;
        job.controller.abort();
        job.reject(new DOMException('已取消生成', 'AbortError'));
        if (this.active === job) this.stop();
        else this.jobs.delete(id);
    }

    cancelAll() {
        for (const id of this.jobs.keys()) this.cancel(id);
    }
}
