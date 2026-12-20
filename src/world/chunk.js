/**
 * Island Adventure - 16x16 World Chunk Data Container
 */

class WorldChunk {
    constructor(cx, cy) {
        this.cx = cx;
        this.cy = cy;
        this.tiles = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE);
        this.heights = new Int8Array(CHUNK_SIZE * CHUNK_SIZE);
        this.cliffEdgeMask = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
        this.cliffDiff = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
        this.vine = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
        this.objects = [];
        this.entities = [];
        this.isGenerated = false;
    }
}

window.WorldChunk = WorldChunk;
