/**
 * ELIZA (Joseph Weizenbaum, 1966). The engine and the rules are the ones in ../eliza/;
 * this wrapper gives them the same interface as the other chatbots on this page.
 */

import { ElizaEngine } from '../../eliza/js/eliza-engine.js';

export class Eliza {
    constructor() {
        this.engine = new ElizaEngine();
        this.ready = null;
    }

    /** Load the rules once (the path is relative to index.html). */
    ensureInitialized() {
        this.ready ??= this.engine.loadRules('../eliza/data/eliza-rules.json').catch(error => {
            this.ready = null; // so that a later message tries again
            throw error;
        });
        return this.ready;
    }

    /** Reply and commit: memory and positions in the response lists move on. */
    async reply(input) {
        await this.ensureInitialized();
        return this.engine.getResponse(input).trace;
    }

    async getResponse(input) {
        return (await this.reply(input)).response;
    }

    reset() { this.engine.reset(); }
}
