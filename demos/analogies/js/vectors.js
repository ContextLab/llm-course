/** The two sets of pre-trained vectors, and how to fetch them. Built by data/build_vectors.py. */

import { EmbeddingModel } from './embeddings.js';

export const SOURCES = {
    glove: {
        name: 'GloVe', year: 2014, textFrom: 'Wikipedia (2014) and newswire articles (the Gigaword 5 collection)', textSize: 'about 6 billion words',
        full: '400,000', link: 'https://nlp.stanford.edu/projects/glove/',
        note: 'All words are lowercase, so "Apple" and "apple" share one vector.'
    },
    word2vec: {
        name: 'Word2Vec', year: 2013, textFrom: 'Google News articles', textSize: 'about 100 billion words',
        full: '3 million', link: 'https://code.google.com/archive/p/word2vec/',
        note: 'Capitals matter in the original, so "Turkey" and "turkey" are separate. Here you get the lowercase one if it is common, otherwise the usual spelling.'
    }
};

const base = new URL('../data/', import.meta.url);

async function get(file) {
    const response = await fetch(new URL(file, base));
    if (!response.ok) throw new Error(`the server answered ${response.status} for ${file}`);
    return response;
}

/** Download and set up one set of vectors. onProgress({loaded, total}) in bytes. */
export async function loadVectors(id, onProgress = () => {}) {
    const words = await (await get(`${id}.words.json`)).json();
    const total = words.length * 300;
    const reader = (await get(`${id}.i8`)).body.getReader();
    const bytes = new Uint8Array(total);
    let loaded = 0;
    for (let part; !(part = await reader.read()).done;) {
        if (loaded + part.value.length > total) throw new Error('the file is longer than expected');
        bytes.set(part.value, loaded);
        loaded += part.value.length;
        onProgress({ loaded, total });
    }
    if (loaded !== total) throw new Error('the download stopped early');
    const model = new EmbeddingModel({ words, data: new Int8Array(bytes.buffer) });
    await model.initialize();
    return model;
}

export const loadPairs = async () => (await get('pairs.json')).json();
