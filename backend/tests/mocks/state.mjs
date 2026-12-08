export const geminiMock = {
  failEmbed: false,
  failGenerate: false,
  missingKeyEmbed: false,
  missingKeyGenerate: false,
  lastEmbedArgs: null,
  lastGenerateArgs: null,
  embedImpl: null,
  generateImpl: null,

  reset() {
    this.failEmbed = false;
    this.failGenerate = false;
    this.missingKeyEmbed = false;
    this.missingKeyGenerate = false;
    this.lastEmbedArgs = null;
    this.lastGenerateArgs = null;
    this.embedImpl = null;
    this.generateImpl = null;
  },
};
