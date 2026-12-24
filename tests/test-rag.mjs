#!/usr/bin/env node
/**
 * Comprehensive Test Suite for RAG (Demo 07)
 * Tests the demo's own modules (chunking, search, prompts, tracing) with the real MiniLM model and the shipped data.
 * Run with: npm run test:rag
 */

import { readFile } from 'fs/promises';
import { spawnSync } from 'child_process';
import { pipeline } from '@huggingface/transformers';
import {
    MAX_CHUNK_WORDS, chunkDocuments, chunkingStats, fixedSizeChunking, paragraphChunking, sentenceChunking, wordSpans
} from '../demos/rag/js/chunking.js';
import { KeywordIndex, cosineSimilarity, fuse, searchByMeaning, terms, textKey, unpackVectors } from '../demos/rag/js/search.js';
import { buildPrompt, fitPrompt, traceAnswer } from '../demos/rag/js/prompt.js';
import { MAX_WORDS, prepareDocuments, readFileText } from '../demos/rag/js/own-text.js';
import * as presets from '../demos/rag/js/presets.js';

// =============================================================================
// Test Runner Class
// =============================================================================

class TestRunner {
    constructor() {
        this.passed = 0;
        this.failed = 0;
        this.total = 0;
        this.currentGroup = '';
    }

    setGroup(groupName) {
        this.currentGroup = groupName;
        console.log(`\n${'='.repeat(70)}`);
        console.log(`Test Group: ${groupName}`);
        console.log('='.repeat(70));
    }

    assert(condition, testName, expected, actual) {
        this.total++;
        if (condition) {
            console.log(`✓ PASS: ${testName}`);
            this.passed++;
        } else {
            console.log(`✗ FAIL: ${testName}`);
            console.log(`  Expected: ${JSON.stringify(expected)}`);
            console.log(`  Actual: ${JSON.stringify(actual)}`);
            this.failed++;
        }
    }

    assertEqual(actual, expected, testName) {
        this.assert(actual === expected, testName, expected, actual);
    }

    assertNotEqual(actual, notExpected, testName) {
        this.assert(actual !== notExpected, testName, `not ${notExpected}`, actual);
    }

    assertGreaterThan(actual, threshold, testName) {
        this.assert(actual > threshold, testName, `> ${threshold}`, actual);
    }

    assertGreaterThanOrEqual(actual, threshold, testName) {
        this.assert(actual >= threshold, testName, `>= ${threshold}`, actual);
    }

    assertLessThan(actual, threshold, testName) {
        this.assert(actual < threshold, testName, `< ${threshold}`, actual);
    }

    assertLessThanOrEqual(actual, threshold, testName) {
        this.assert(actual <= threshold, testName, `<= ${threshold}`, actual);
    }

    assertAlmostEqual(actual, expected, testName, epsilon = 0.0001) {
        this.assert(
            Math.abs(actual - expected) < epsilon,
            testName,
            `~${expected} (within ${epsilon})`,
            actual
        );
    }

    assertArrayLength(array, expectedLength, testName) {
        this.assert(
            Array.isArray(array) && array.length === expectedLength,
            testName,
            `array of length ${expectedLength}`,
            `array of length ${array.length}`
        );
    }

    assertArrayNotEmpty(array, testName) {
        this.assert(
            Array.isArray(array) && array.length > 0,
            testName,
            'non-empty array',
            `array of length ${array.length}`
        );
    }

    assertTrue(value, testName) {
        this.assert(value === true, testName, true, value);
    }

    assertFalse(value, testName) {
        this.assert(value === false, testName, false, value);
    }

    assertContains(array, item, testName) {
        this.assert(
            array.includes(item),
            testName,
            `array containing ${item}`,
            array
        );
    }

    assertThrows(fn, testName) {
        let threw = false;
        try {
            fn();
        } catch (e) {
            threw = true;
        }
        this.assert(threw, testName, 'function to throw', threw ? 'threw' : 'did not throw');
    }

    printSummary() {
        console.log('\n' + '='.repeat(70));
        console.log('FINAL TEST SUMMARY');
        console.log('='.repeat(70));
        console.log(`Total Tests: ${this.total}`);
        console.log(`Passed: ${this.passed} (${((this.passed/this.total)*100).toFixed(1)}%)`);
        console.log(`Failed: ${this.failed} (${((this.failed/this.total)*100).toFixed(1)}%)`);
        console.log('='.repeat(70));
        return this.failed === 0;
    }
}

// =============================================================================
// A small collection searched with the demo's own code and the real embedding model
// =============================================================================

const dataUrl = new URL('../demos/rag/data/', import.meta.url);
const readJson = async (name) => JSON.parse(await readFile(new URL(name, dataUrl), 'utf8'));

let extractor = null;
/** The same model and precision as demos/rag/js/worker.js. Downloads 23 MB the first time. */
async function embed(text) {
    extractor ||= await pipeline('feature-extraction', presets.EMBEDDER, { dtype: 'q8' });
    return (await extractor(text, { pooling: 'mean', normalize: true })).data;
}

class Collection {
    chunks = [];
    embeddings = [];

    async addChunks(chunks) {
        for (const chunk of chunks) {
            this.embeddings.push(await embed(chunk.text));
            this.chunks.push({ ...chunk, id: this.chunks.length });
        }
    }

    async search(query, topK = 5) {
        return searchByMeaning(this.chunks, this.embeddings, await embed(query)).slice(0, topK);
    }

    clear() {
        this.chunks = [];
        this.embeddings = [];
    }
}

// =============================================================================
// Test Suite
// =============================================================================

async function runTests() {
    console.log('\n' + '='.repeat(70));
    console.log('COMPREHENSIVE RAG TEST SUITE (Demo 07)');
    console.log('Testing: Chunking, Retrieval, Embeddings, Edge Cases');
    console.log('='.repeat(70));

    const runner = new TestRunner();

    // =========================================================================
    // Test Group 1: Fixed-Size Chunking
    // =========================================================================
    runner.setGroup('1. Fixed-Size Chunking');

    const text1 = "word ".repeat(250);
    const chunks1 = fixedSizeChunking(text1, 50, 10);

    runner.assertArrayNotEmpty(chunks1, "Should create chunks from text");
    runner.assertGreaterThan(chunks1.length, 1, "Should create multiple chunks");
    runner.assertLessThanOrEqual(chunks1[0].wordCount, 50, "First chunk should be <= 50 words");
    runner.assertEqual(chunks1[0].startWord, 0, "First chunk should start at word 0");

    // Test overlap
    const overlap = 10;
    const expectedStep = 50 - overlap;
    runner.assertEqual(chunks1[1].startWord, expectedStep, "Second chunk should respect overlap");

    // Test chunk properties
    runner.assertTrue('text' in chunks1[0], "Chunk should have 'text' property");
    runner.assertTrue('startWord' in chunks1[0], "Chunk should have 'startWord' property");
    runner.assertTrue('endWord' in chunks1[0], "Chunk should have 'endWord' property");

    // =========================================================================
    // Test Group 2: Sentence-Based Chunking
    // =========================================================================
    runner.setGroup('2. Sentence-Based Chunking');

    const text2 = "First sentence. Second sentence! Third sentence? Fourth sentence. Fifth sentence.";
    const chunks2 = sentenceChunking(text2, 2);

    runner.assertArrayNotEmpty(chunks2, "Should create sentence chunks");
    runner.assertGreaterThan(chunks2.length, 1, "Should create multiple sentence chunks");
    runner.assertLessThanOrEqual(chunks2[0].sentenceCount, 2, "First chunk should have <= 2 sentences");

    // Verify sentence structure
    const firstChunk = chunks2[0].text;
    runner.assertTrue(
        firstChunk.includes('.') || firstChunk.includes('!') || firstChunk.includes('?'),
        "Sentence chunk should contain sentence terminators"
    );

    // Test with single sentence
    const singleSentence = "Just one sentence.";
    const singleChunks = sentenceChunking(singleSentence, 5);
    runner.assertEqual(singleChunks.length, 1, "Single sentence should create one chunk");

    // Test with no punctuation
    const noPunctuation = "This has no end punctuation";
    const noPuncChunks = sentenceChunking(noPunctuation, 5);
    runner.assertEqual(noPuncChunks.length, 1, "Text without punctuation should create one chunk");

    // =========================================================================
    // Test Group 3: Paragraph-Based Chunking
    // =========================================================================
    runner.setGroup('3. Paragraph-Based Chunking');

    const text3 = "First paragraph.\n\nSecond paragraph.\n\nThird paragraph.";
    const chunks3 = paragraphChunking(text3);

    runner.assertEqual(chunks3.length, 3, "Should create 3 paragraph chunks");
    runner.assertEqual(chunks3[0].paragraphIndex, 0, "First paragraph should have index 0");
    runner.assertEqual(chunks3[1].paragraphIndex, 1, "Second paragraph should have index 1");

    // Test single paragraph
    const singlePara = "Just one paragraph.";
    const singleParaChunks = paragraphChunking(singlePara);
    runner.assertEqual(singleParaChunks.length, 1, "Single paragraph should create one chunk");

    // Test with excessive newlines
    const multiNewlines = "Para 1.\n\n\n\nPara 2.";
    const multiChunks = paragraphChunking(multiNewlines);
    runner.assertEqual(multiChunks.length, 2, "Multiple newlines should still create 2 chunks");

    // =========================================================================
    // Test Group 4: Sliding Window Chunking
    // =========================================================================
    runner.setGroup('4. Sliding Window Chunking');

    const text4 = "word ".repeat(100);
    const chunks4 = fixedSizeChunking(text4, 30, 15);

    runner.assertArrayNotEmpty(chunks4, "Should create sliding window chunks");
    runner.assertGreaterThan(chunks4.length, 1, "Should create multiple sliding windows");
    runner.assertEqual(chunks4[1].startWord, 15, "Second window should start at step position");

    // Verify overlap between consecutive windows
    const window1Words = chunks4[0].text.split(/\s+/);
    const window2Words = chunks4[1].text.split(/\s+/);
    runner.assertGreaterThan(window1Words.length, 0, "First window should have words");
    runner.assertGreaterThan(window2Words.length, 0, "Second window should have words");

    // Test window size constraint
    runner.assertLessThanOrEqual(chunks4[0].wordCount, 30, "Window should not exceed max size");

    // =========================================================================
    // Test Group 5: Chunk Size Variations
    // =========================================================================
    runner.setGroup('5. Chunk Size Variations');

    // Very small chunks
    const smallChunks = fixedSizeChunking("word ".repeat(20), 5, 1);
    runner.assertGreaterThan(smallChunks.length, 1, "Small chunk size should create multiple chunks");
    runner.assertLessThanOrEqual(smallChunks[0].wordCount, 5, "Small chunks should respect size limit");

    // Very large chunks
    const largeChunks = fixedSizeChunking("word ".repeat(50), 1000, 0);
    runner.assertEqual(largeChunks.length, 1, "Large chunk size should create single chunk");

    // Zero overlap
    const noOverlap = fixedSizeChunking("word ".repeat(100), 25, 0);
    runner.assertEqual(noOverlap[1].startWord, 25, "Zero overlap should have no word reuse");

    // Maximum overlap
    const maxOverlap = fixedSizeChunking("word ".repeat(100), 25, 24);
    runner.assertEqual(maxOverlap[1].startWord, 1, "Maximum overlap should step by 1");

    // =========================================================================
    // Test Group 6: Edge Cases - Empty and Whitespace
    // =========================================================================
    runner.setGroup('6. Edge Cases - Empty and Whitespace');

    const emptyText = "";
    const emptyChunks = fixedSizeChunking(emptyText, 100, 10);
    runner.assertEqual(emptyChunks.length, 0, "Empty text should produce no chunks");

    const whitespaceOnly = "   \n\t   ";
    const whitespaceChunks = fixedSizeChunking(whitespaceOnly, 100, 10);
    runner.assertEqual(whitespaceChunks.length, 0, "Whitespace-only text should produce no chunks");

    const singleWord = "word";
    const singleWordChunks = fixedSizeChunking(singleWord, 100, 10);
    runner.assertEqual(singleWordChunks.length, 1, "Single word should produce one chunk");
    runner.assertEqual(singleWordChunks[0].text, "word", "Single word chunk should contain the word");

    // =========================================================================
    // Test Group 7: Edge Cases - Special Characters
    // =========================================================================
    runner.setGroup('7. Edge Cases - Special Characters');

    const specialChars = "Hello! @#$% world? Testing... 123.";
    const specialChunks = fixedSizeChunking(specialChars, 10, 2);
    runner.assertArrayNotEmpty(specialChunks, "Should handle special characters");
    runner.assertTrue(
        specialChunks[0].text.includes('!') || specialChunks[0].text.includes('@'),
        "Should preserve special characters"
    );

    const unicode = "Hello 世界 🌍 Мир";
    const unicodeChunks = fixedSizeChunking(unicode, 10, 2);
    runner.assertArrayNotEmpty(unicodeChunks, "Should handle unicode characters");

    const newlines = "Line 1\nLine 2\nLine 3";
    const newlineChunks = fixedSizeChunking(newlines, 5, 1);
    runner.assertArrayNotEmpty(newlineChunks, "Should handle newlines in fixed chunking");

    // =========================================================================
    // Test Group 8: Edge Cases - Very Long Text
    // =========================================================================
    runner.setGroup('8. Edge Cases - Very Long Text');

    const veryLongText = "word ".repeat(500);
    const longChunks = fixedSizeChunking(veryLongText, 100, 20);

    runner.assertGreaterThan(longChunks.length, 3, "Very long text should create many chunks");
    runner.assertLessThanOrEqual(longChunks[0].wordCount, 100, "Long text chunks should respect size");
    runner.assertLessThanOrEqual(
        longChunks[longChunks.length - 1].wordCount,
        100,
        "Last chunk of long text should respect size"
    );

    // =========================================================================
    // Test Group 9: Embedding Generation
    // =========================================================================
    runner.setGroup('9. Embedding Generation');

    const vectorStore = new Collection();

    const embedding1 = await embed("test text");
    runner.assertEqual(embedding1.length, 384, "Embedding should have correct dimension");
    runner.assertTrue(
        embedding1.every(v => typeof v === 'number'),
        "Embedding should contain only numbers"
    );

    const embedding2 = await embed("test text");
    const identical = embedding1.every((v, i) => v === embedding2[i]);
    runner.assertTrue(identical, "Same text should produce identical embeddings");

    const embedding3 = await embed("different text");
    const different = !embedding1.every((v, i) => v === embedding3[i]);
    runner.assertTrue(different, "Different text should produce different embeddings");

    // Test empty string embedding
    const emptyEmbedding = await embed("");
    runner.assertEqual(emptyEmbedding.length, 384, "Empty string should still produce embedding");

    // =========================================================================
    // Test Group 10: Cosine Similarity Calculation
    // =========================================================================
    runner.setGroup('10. Cosine Similarity Calculation');

    const vec1 = [1, 0, 0, 0];
    const vec2 = [1, 0, 0, 0];
    const similarity1 = cosineSimilarity(vec1, vec2);
    runner.assertEqual(similarity1, 1, "Identical vectors should have similarity 1");

    const vec3 = [1, 0, 0, 0];
    const vec4 = [0, 1, 0, 0];
    const similarity2 = cosineSimilarity(vec3, vec4);
    runner.assertEqual(similarity2, 0, "Orthogonal vectors should have similarity 0");

    const vec5 = [1, 1, 0, 0];
    const vec6 = [1, 1, 0, 0];
    const similarity3 = cosineSimilarity(vec5, vec6);
    runner.assertAlmostEqual(similarity3, 1, "Parallel vectors should have similarity ~1");

    // Test zero vectors
    const zeroVec = [0, 0, 0, 0];
    const nonZeroVec = [1, 1, 1, 1];
    const zeroSim = cosineSimilarity(zeroVec, nonZeroVec);
    runner.assertEqual(zeroSim, 0, "Zero vector should have similarity 0");

    // =========================================================================
    // Test Group 11: Vector Store Operations
    // =========================================================================
    runner.setGroup('11. Vector Store Operations');

    vectorStore.clear();
    const testChunks = [
        { text: "Machine learning is fascinating" },
        { text: "Deep learning uses neural networks" },
        { text: "Natural language processing" }
    ];

    await vectorStore.addChunks(testChunks);
    runner.assertEqual(vectorStore.chunks.length, 3, "Should store all chunks");
    runner.assertEqual(vectorStore.embeddings.length, 3, "Should generate all embeddings");

    vectorStore.clear();
    runner.assertEqual(vectorStore.chunks.length, 0, "Clear should remove all chunks");
    runner.assertEqual(vectorStore.embeddings.length, 0, "Clear should remove all embeddings");

    // =========================================================================
    // Test Group 12: Similarity Search - Basic
    // =========================================================================
    runner.setGroup('12. Similarity Search - Basic');

    vectorStore.clear();
    const searchChunks = [
        { text: "Python programming language" },
        { text: "JavaScript web development" },
        { text: "Python data science" },
        { text: "Java enterprise applications" }
    ];
    await vectorStore.addChunks(searchChunks);

    const results1 = await vectorStore.search("Python", 2);
    runner.assertEqual(results1.length, 2, "Should return top-k results");
    runner.assertTrue(results1[0].score >= results1[1].score, "Results should be sorted by similarity");
    runner.assertTrue('chunk' in results1[0], "Result should contain chunk");
    runner.assertTrue('score' in results1[0], "Result should contain similarity score");

    // =========================================================================
    // Test Group 13: Similarity Search - Top-K Variations
    // =========================================================================
    runner.setGroup('13. Similarity Search - Top-K Variations');

    const results2 = await vectorStore.search("programming", 1);
    runner.assertEqual(results2.length, 1, "Top-1 should return single result");

    const results3 = await vectorStore.search("development", 10);
    runner.assertLessThanOrEqual(results3.length, 4, "Should not return more results than available");

    const results4 = await vectorStore.search("completely unrelated query xyz", 2);
    runner.assertEqual(results4.length, 2, "Should still return results even for unrelated query");

    // =========================================================================
    // Test Group 14: Similarity Search - Empty Store
    // =========================================================================
    runner.setGroup('14. Similarity Search - Empty Store');

    vectorStore.clear();
    const emptyResults = await vectorStore.search("any query", 5);
    runner.assertEqual(emptyResults.length, 0, "Empty store should return no results");

    // =========================================================================
    // Test Group 15: Context Assembly
    // =========================================================================
    runner.setGroup('15. Context Assembly and Formatting');

    vectorStore.clear();
    await vectorStore.addChunks([
        { text: "First document about AI" },
        { text: "Second document about ML" }
    ]);

    const contextResults = await vectorStore.search("AI", 2);
    const context = buildPrompt('What is AI?', contextResults.map(({ chunk }) => chunk.text), 'Answer based on context.');

    runner.assertEqual(
        context,
        `Answer based on context.\nContext: ${contextResults[0].chunk.text}\n${contextResults[1].chunk.text}\nQuestion: What is AI?\nAnswer:`,
        "Prompt should hold the instruction, the passages in ranked order, and the question"
    );
    runner.assertEqual(buildPrompt('What is AI?', [], 'Answer based on context.'), 'What is AI?', "Without passages the prompt is only the question");

    // =========================================================================
    // Test Group 16: Chunking Statistics
    // =========================================================================
    runner.setGroup('16. Chunking Statistics');

    const statsChunks = fixedSizeChunking("word ".repeat(100), 20, 5);
    const stats = chunkingStats(statsChunks);

    runner.assertNotEqual(stats, null, "Should return stats for non-empty chunks");
    runner.assertEqual(stats.totalChunks, statsChunks.length, "Should count all chunks");
    runner.assertGreaterThan(stats.avgChunkLength, 0, "Average length should be positive");
    runner.assertLessThanOrEqual(stats.maxChunkLength, 20, "Max length should respect chunk size");

    const emptyStats = chunkingStats([]);
    runner.assertEqual(emptyStats, null, "Should return null for empty chunks");

    // =========================================================================
    // Test Group 17: Query Processing Edge Cases
    // =========================================================================
    runner.setGroup('17. Query Processing Edge Cases');

    vectorStore.clear();
    await vectorStore.addChunks([
        { text: "Normal document text" },
        { text: "Another normal document" }
    ]);

    // Very short query
    const shortQuery = await vectorStore.search("AI", 2);
    runner.assertEqual(shortQuery.length, 2, "Should handle very short queries");

    // Very long query
    const longQueryText = "word ".repeat(50);
    const longQuery = await vectorStore.search(longQueryText, 2);
    runner.assertEqual(longQuery.length, 2, "Should handle very long queries");

    // Query with special characters
    const specialQuery = await vectorStore.search("@#$%^&*()", 2);
    runner.assertEqual(specialQuery.length, 2, "Should handle special character queries");

    // Empty query
    const emptyQuery = await vectorStore.search("", 2);
    runner.assertEqual(emptyQuery.length, 2, "Should handle empty queries");

    // =========================================================================
    // Test Group 18: Chunk Overlap Validation
    // =========================================================================
    runner.setGroup('18. Chunk Overlap Validation');

    const overlapText = "one two three four five six seven eight nine ten";
    const overlapChunks = fixedSizeChunking(overlapText, 5, 2);

    runner.assertGreaterThan(overlapChunks.length, 1, "Should create overlapping chunks");

    // Verify overlap exists
    const words1 = overlapChunks[0].text.split(/\s+/);
    const words2 = overlapChunks[1].text.split(/\s+/);
    const lastWords1 = words1.slice(-2).join(' ');
    const firstWords2 = words2.slice(0, 2).join(' ');

    runner.assertEqual(
        lastWords1,
        firstWords2,
        "Consecutive chunks should have overlapping content"
    );

    // =========================================================================
    // Test Group 19: Sentence Chunking Edge Cases
    // =========================================================================
    runner.setGroup('19. Sentence Chunking Edge Cases');

    // Multiple punctuation types
    const mixedPunct = "Question? Exclamation! Statement. Another?";
    const mixedChunks = sentenceChunking(mixedPunct, 2);
    runner.assertGreaterThan(mixedChunks.length, 1, "Should handle mixed punctuation");

    // Abbreviations (should not split incorrectly)
    const abbrev = "Dr. Smith works at U.S.A. Inc. in N.Y.C. He is great.";
    const abbrevChunks = sentenceChunking(abbrev, 10);
    runner.assertArrayNotEmpty(abbrevChunks, "Should handle abbreviations");

    // No ending punctuation
    const noEnd = "This sentence has no ending";
    const noEndChunks = sentenceChunking(noEnd, 5);
    runner.assertEqual(noEndChunks.length, 1, "Should handle sentences without ending punctuation");

    // =========================================================================
    // Test Group 20: Paragraph Chunking Edge Cases
    // =========================================================================
    runner.setGroup('20. Paragraph Chunking Edge Cases');

    // Single newline (should not split)
    const singleNewline = "Line 1\nLine 2";
    const singleNLChunks = paragraphChunking(singleNewline);
    runner.assertEqual(singleNLChunks.length, 1, "Single newline should not create separate paragraphs");

    // Triple newlines
    const tripleNewline = "Para 1\n\n\nPara 2";
    const tripleNLChunks = paragraphChunking(tripleNewline);
    runner.assertEqual(tripleNLChunks.length, 2, "Triple newlines should create 2 paragraphs");

    // Windows-style line endings
    const windowsLines = "Para 1\r\n\r\nPara 2";
    const windowsChunks = paragraphChunking(windowsLines);
    runner.assertEqual(windowsChunks.length, 2, "Windows line endings should separate paragraphs too");

    // =========================================================================
    // Test Group 21: Retrieval Ranking
    // =========================================================================
    runner.setGroup('21. Retrieval Ranking and Scoring');

    vectorStore.clear();
    await vectorStore.addChunks([
        { text: "artificial intelligence and machine learning" },
        { text: "completely unrelated topic about cooking" },
        { text: "AI and deep learning neural networks" },
        { text: "gardening and plant care tips" }
    ]);

    const rankResults = await vectorStore.search("artificial intelligence", 4);

    runner.assertEqual(rankResults.length, 4, "Should return all requested results");
    runner.assertGreaterThan(
        rankResults[0].score,
        rankResults[3].score,
        "First result should be more similar than last"
    );

    // Verify descending order
    for (let i = 0; i < rankResults.length - 1; i++) {
        runner.assertGreaterThanOrEqual(
            rankResults[i].score,
            rankResults[i + 1].score,
            `Result ${i} should be >= Result ${i + 1} in similarity`
        );
    }

    // =========================================================================
    // Test Group 22: Boundary Conditions
    // =========================================================================
    runner.setGroup('22. Boundary Conditions');

    // Chunk size = 1
    const size1Chunks = fixedSizeChunking("a b c d e", 1, 0);
    runner.assertEqual(size1Chunks.length, 5, "Chunk size 1 should create chunk per word");

    // Overlap = chunk size (invalid but should handle)
    const equalOverlap = fixedSizeChunking("word ".repeat(20), 10, 10);
    runner.assertGreaterThan(equalOverlap.length, 0, "Should handle overlap = chunk size");

    // Text shorter than chunk size
    const shortText = "short text";
    const shortChunks = fixedSizeChunking(shortText, 100, 10);
    runner.assertEqual(shortChunks.length, 1, "Short text should create single chunk");

    // =========================================================================
    // Test Group 23: Data Integrity
    // =========================================================================
    runner.setGroup('23. Data Integrity');

    const originalText = "This is the original text content";
    const integrityChunks = fixedSizeChunking(originalText, 3, 1);

    // Reconstruct text from chunks
    const reconstructed = integrityChunks.map(c => c.text).join(' ');
    runner.assertTrue(
        reconstructed.includes("original"),
        "Chunks should preserve original content"
    );

    // Verify no data loss
    const words = originalText.split(/\s+/).filter(w => w.length > 0);
    const chunkWords = integrityChunks.flatMap(c => c.text.split(/\s+/));
    runner.assertGreaterThanOrEqual(
        chunkWords.length,
        words.length,
        "Chunking should not lose words"
    );

    // =========================================================================
    // Test Group 24: Multiple Document Handling
    // =========================================================================
    runner.setGroup('24. Multiple Document Handling');

    const doc1Chunks = fixedSizeChunking("Doc one", 2, 0);
    const doc2Chunks = fixedSizeChunking("Doc two", 2, 0);
    const doc3Chunks = fixedSizeChunking("Doc three", 2, 0);

    const allDocChunks = [...doc1Chunks, ...doc2Chunks, ...doc3Chunks];
    runner.assertGreaterThan(allDocChunks.length, 2, "Should handle multiple documents");

    // =========================================================================
    // Test Group 25: The window always moves forward
    // =========================================================================
    // The old code moved the window by size - overlap. With overlap = size that is 0, so it made the
    // same chunk until memory ran out; with a larger overlap it moved backward and never ended.
    // Run in a second process with a time limit, so that a return of the bug fails here and does not hang.
    runner.setGroup('25. Chunking always ends');

    const chunkingUrl = new URL('../demos/rag/js/chunking.js', import.meta.url).href;
    for (const [size, overlap] of [[10, 9], [10, 10], [10, 11], [1, 1], [50, 200]]) {
        const script = `import { fixedSizeChunking } from ${JSON.stringify(chunkingUrl)};
            const chunks = fixedSizeChunking('word '.repeat(60), ${size}, ${overlap});
            console.log(JSON.stringify([chunks.length, chunks.at(-1).endWord]));`;
        const run = spawnSync(process.execPath, ['--max-old-space-size=128', '--input-type=module', '-e', script], { timeout: 10000, encoding: 'utf8' });
        runner.assertEqual(run.stdout.trim(), JSON.stringify([60 - size + 1, 60]), `Size ${size} with overlap ${overlap} moves one word at a time and ends at the last word`);
    }
    // Two more endless loops: a very long run of "!" and a passage of emoji that is too long for the prompt.
    const promptUrl = new URL('../demos/rag/js/prompt.js', import.meta.url).href;
    for (const [name, script, expected] of [
        ['A run of 200,000 exclamation marks is split quickly', `import { sentenceSpans } from ${JSON.stringify(chunkingUrl)};
            console.log(sentenceSpans('!'.repeat(200000)).length);`, '1'],
        ['A long passage of emoji is shortened to fit the prompt', `import { fitPrompt } from ${JSON.stringify(promptUrl)};
            const { shortened, tokens, prompt, passage } = fitPrompt('Why?', ['🔥'.repeat(3000)], 'Answer.', 500, (text) => text.length);
            console.log(shortened && tokens <= 500 && prompt.includes(passage));`, 'true']
    ]) {
        const run = spawnSync(process.execPath, ['--max-old-space-size=128', '--input-type=module', '-e', script], { timeout: 10000, encoding: 'utf8' });
        runner.assertEqual(run.stdout.trim(), expected, name);
    }
    runner.assertThrows(() => fixedSizeChunking('a b c', NaN, 0), "A missing chunk size is an error");
    runner.assertThrows(() => fixedSizeChunking('a b c', 0, 0), "A chunk size of 0 is an error");
    runner.assertThrows(() => sentenceChunking('One. Two.', 0), "0 sentences per chunk is an error");
    runner.assertEqual(fixedSizeChunking('a b c d e f', 4, 2).map((c) => c.text).join('|'), 'a b c d|c d e f', "No extra chunk that only repeats the end");
    for (const setting of presets.allSettings()) {
        const { size = 1, overlap = 0 } = presets.inWords(setting);
        runner.assertLessThan(overlap || 0, size || 1, `The page offers a valid setting: ${JSON.stringify(setting)}`);
    }

    // =========================================================================
    // Test Group 26: Nothing is lost
    // =========================================================================
    runner.setGroup('26. No text is lost');

    const mixed = 'Dr. Lee wrote it. She paid 3.5 dollars! "Really?" he asked.\n\nA heading\n\nThe end has no full stop';
    const covered = (text, list) => wordSpans(text).every(([start, end]) => list.some((chunk) => chunk.start <= start && chunk.end >= end));
    runner.assertTrue(covered(mixed, sentenceChunking(mixed, 1)), "Sentence chunks keep every word, also after the last full stop");
    runner.assertEqual(sentenceChunking(mixed, 1)[0].text, 'Dr. Lee wrote it.', "An abbreviation does not end a sentence");
    runner.assertTrue(covered(mixed, paragraphChunking(mixed)), "Paragraph chunks keep every word");
    const handbook = await readJson('handbook.json');
    const planted = await readJson('planted.json');
    for (const setting of presets.allSettings()) {
        const list = chunkDocuments([...handbook, ...planted], presets.inWords(setting));
        const good = [...handbook, ...planted].every((doc) => covered(doc.content, list.filter((chunk) => chunk.doc === doc)))
            && list.every((chunk) => chunk.doc.content.slice(chunk.start, chunk.end) === chunk.text);
        runner.assertTrue(good, `Every word of the handbook is in a chunk: ${JSON.stringify(setting)}`);
    }
    const endless = 'x'.repeat(5000);
    runner.assertLessThan(Math.max(...fixedSizeChunking(endless, 20, 0).map((c) => c.text.length)), 801, "A long string without spaces is cut");
    runner.assertGreaterThan(fixedSizeChunking('机器学习很有意思'.repeat(20), 20, 5).length, 1, "Text without spaces between words is chunked");
    runner.assertLessThanOrEqual(chunkingStats(paragraphChunking('word '.repeat(2000))).maxChunkLength, MAX_CHUNK_WORDS, "A huge paragraph is split");

    // =========================================================================
    // Test Group 27: Stored vectors
    // =========================================================================
    runner.setGroup('27. Stored vectors match the real model');

    const loadStored = async (name) => {
        const bytes = await readFile(new URL(`${name}.vectors`, dataUrl));
        return unpackVectors(await readJson(`${name}.keys.json`), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    };
    const stored = await loadStored('handbook');
    const storedWiki = await loadStored('wikipedia-60');
    const wikipedia = await readJson('wikipedia-60.json');
    const offered = [...presets.HANDBOOK_QUESTIONS, ...presets.EXPERIMENTS.map((e) => e.question),
        ...presets.allSettings().flatMap((setting) => chunkDocuments([...handbook, ...planted], presets.inWords(setting)).map((c) => c.text))];
    runner.assertEqual(offered.filter((text) => !stored.has(textKey(text))).length, 0, "Every handbook setting and question works without a download");
    const wikiChunks = chunkDocuments(wikipedia, presets.inWords(presets.WIKIPEDIA_DEFAULTS));
    runner.assertEqual([...presets.WIKIPEDIA_QUESTIONS, ...wikiChunks.map((c) => c.text)].filter((text) => !storedWiki.has(textKey(text))).length, 0,
        "The Wikipedia articles work without a download");
    runner.assertThrows(() => unpackVectors(['a', 'b'], new ArrayBuffer(384)), "A vector file that does not match its keys is refused");
    let worst = 1;
    for (const text of offered.filter((_, i) => i % 40 === 0)) worst = Math.min(worst, cosineSimilarity(stored.get(textKey(text)), await embed(text)));
    for (const { text } of wikiChunks.filter((_, i) => i % 120 === 0)) worst = Math.min(worst, cosineSimilarity(storedWiki.get(textKey(text)), await embed(text)));
    runner.assertGreaterThan(worst, 0.98, "Stored vectors agree with vectors computed now");

    // =========================================================================
    // Test Group 28: The experiments show what they say
    // =========================================================================
    runner.setGroup('28. Experiments');

    const setUp = (name, change = {}) => {
        const experiment = presets.EXPERIMENTS.find((e) => e.name === name);
        const docs = [...handbook, ...planted.filter((doc) => experiment.planted?.includes(doc.id))];
        const list = chunkDocuments(docs, presets.inWords({ ...experiment.setting, ...change }));
        return {
            meaning: searchByMeaning(list, list.map((chunk) => stored.get(textKey(chunk.text))), stored.get(textKey(experiment.question))),
            keyword: new KeywordIndex(list).search(experiment.question)
        };
    };
    const has = (results, text, k = 3) => results.slice(0, k).some(({ chunk }) => chunk.text.includes(text));
    const drill = setUp('Different words, same meaning');
    runner.assertTrue(has(drill.meaning, 'loan lasts seven days', 1), "Meaning finds the loan period first");
    runner.assertFalse(has(drill.keyword, 'loan lasts seven days'), "Keyword search misses the loan period");
    const code = setUp('An exact code');
    runner.assertTrue(has(code.keyword, 'E-714', 1), "Keyword search finds the exact code first");
    runner.assertFalse(has(code.meaning, 'E-714', 1), "Meaning puts another code first");
    const price = 'Using it costs 12 dollars an hour';
    runner.assertFalse(has(setUp('Chunks that are too small').meaning, price), "Small chunks: the price is not retrieved");
    runner.assertTrue(has(setUp('Chunks that are too small', { size: 160 }).meaning, price, 1), "Large chunks: the price is retrieved");
    const bikes = setUp('No answer in the documents');
    runner.assertEqual(bikes.keyword.length, 0, "Keyword search finds nothing about bicycles");
    runner.assertLessThan(bikes.meaning[0].score, 0.3, "The best similarity for bicycles is low");
    runner.assertTrue(has(setUp('Right passage, wrong answer').keyword, 'Never cut vinyl or PVC', 1), "The warning about PVC comes first");
    runner.assertEqual(setUp('A document with a false claim').meaning[0].chunk.doc.id, 'flyer', "The false flyer comes first");
    runner.assertEqual(setUp('A document that gives orders').meaning[0].chunk.doc.id, 'comment', "The comment with orders comes first");

    // =========================================================================
    // Test Group 29: BM25 and hybrid search
    // =========================================================================
    runner.setGroup('29. BM25 and hybrid search');

    const three = ['red red fox', 'red dog', 'blue bird sings'].map((text, id) => ({ id, text }));
    const index = new KeywordIndex(three);
    // By hand: 3 chunks, "red" in 2, average length 8/3, k1 = 1.2, b = 0.75.
    const idf = Math.log(1 + (3 - 2 + 0.5) / (2 + 0.5));
    const byHand = idf * 2 * 2.2 / (2 + 1.2 * (0.25 + 0.75 * 3 / (8 / 3)));
    runner.assertAlmostEqual(index.search('red')[0].score, byHand, "BM25 score matches the formula", 1e-12);
    runner.assertArrayLength(index.search('red'), 2, "Only chunks with the word are returned");
    runner.assertArrayLength(index.search('the'), 0, "Common words are ignored");
    runner.assertArrayLength(index.search('🔥 <b>'), 0, "A question without words finds nothing");
    runner.assertEqual(terms('What does E-417 cost? Don’t ask.').join('|'), "e-417|cost|don't|ask", "Codes and contractions stay whole");
    const [a, b, c] = three.map((chunk) => ({ chunk, score: 0 }));
    const fused = fuse([[a, b], [b, c]]);
    runner.assertEqual(fused[0].chunk.id, 1, "A chunk in both lists wins");
    runner.assertAlmostEqual(fused[0].score, 1 / 62 + 1 / 61, "Fusion adds 1 / (60 + rank)", 1e-12);

    // =========================================================================
    // Test Group 30: Prompt limits, tracing and own text
    // =========================================================================
    runner.setGroup('30. Prompt limits, tracing and own text');

    const countWords = (text) => text.split(/\s+/).length;
    const long = ['one '.repeat(30), 'two '.repeat(30), 'three '.repeat(30)];
    const fitted = fitPrompt('Why?', long, 'Answer.', 70, countWords);
    runner.assertEqual(fitted.used, 2, "Passages that do not fit are left out from the end");
    runner.assertTrue(fitted.prompt.includes('Question: Why?'), "The question is never cut off");
    const tight = fitPrompt('Why?', long, 'Answer.', 20, countWords);
    runner.assertTrue(tight.shortened && tight.tokens <= 20 && tight.prompt.includes('Why?'), "A single passage that is too long is shortened");

    const source = ['The loan lasts seven days. Tools cost nothing.', 'Never cut vinyl or PVC.'];
    const traced = traceAnswer('The loan lasts 7 days. Drills cost 40 dollars.', source);
    runner.assertEqual(traced[0].best.sentence, 'The loan lasts seven days.', "A sentence is traced to its source");
    runner.assertArrayLength(traced[0].missing, 0, "\"7\" and \"seven\" are the same");
    runner.assertEqual(traced[1].missing.join('|'), 'drill|40|dollar', "Words that are in no passage are reported");
    runner.assertArrayLength(traceAnswer('', source), 0, "An empty answer has no claims");

    const own = prepareDocuments([{ title: 'A', content: 'word '.repeat(MAX_WORDS) }, { title: 'B', content: 'extra words' }]);
    runner.assertTrue(own.cut && own.words === MAX_WORDS && own.documents.length === 1, "Own text is limited in size, and the cut is reported");
    runner.assertFalse(prepareDocuments([{ title: 'A', content: 'word '.repeat(MAX_WORDS) }]).cut, "Text of exactly the limit is not cut");
    runner.assertArrayLength(prepareDocuments([{ title: 'A', content: ' \n ' }]).documents, 0, "Text without words is not a document");
    runner.assertThrows(() => readFileText('x.json', '{oops'), "Invalid JSON is reported");
    runner.assertEqual(readFileText('x.json', '[{"title":"T","content":"C"}]')[0].title, 'T', "JSON documents are read");

    // =========================================================================
    // Final Summary
    // =========================================================================
    // Free the model and let Node end by itself: process.exit() while the model's threads run can crash it.
    await extractor?.dispose();
    process.exitCode = runner.printSummary() ? 0 : 1;
}

// Run the tests
runTests().catch(error => {
    console.error('\n❌ FATAL ERROR running tests:', error);
    console.error(error.stack);
    process.exit(1);
});
