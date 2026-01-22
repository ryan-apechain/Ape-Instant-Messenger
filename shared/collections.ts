// Popular NFT collections on ApeChain/Ethereum that can be used for profile pictures
// These are pre-seeded to help with NFT discovery via useGlyphOwnershipCheck

export interface KnownCollection {
  name: string;
  contractAddress: string;
  brand?: string;
}

export const KNOWN_COLLECTIONS: KnownCollection[] = [
  { name: "BAYC", contractAddress: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d", brand: "Yuga" },
  { name: "MAYC", contractAddress: "0x60e4d786628fea6478f785a6d7e704777c86a7c6", brand: "Yuga" },
  { name: "BAKC", contractAddress: "0xba30e5f9bb24caa003e9f2f0497ad287fdf95623", brand: "Yuga" },
  { name: "Boximus", contractAddress: "0x7d23b40319b7124bc20d35b86424f0f6053e01d3", brand: "Yuga" },
  { name: "Kodas", contractAddress: "0xe012baf811cf9c05c408e879c399960d1f305903", brand: "Yuga" },
  { name: "Gobs", contractAddress: "0xbebaa24108d6a03c7331464270b95278bbbe6ff7" },
  { name: "Dengs", contractAddress: "0x2cf92fe634909a9cf5e41291f54e5784d234cf8d" },
  { name: "Clutch Puppies", contractAddress: "0x1b16c0b69d4a30c42c92c873c4873787afcbec5c" },
  { name: "G's", contractAddress: "0xb3443b6bd585ba4118cae2bedb61c7ec4a8281df" },
  { name: "Chimpdenza", contractAddress: "0x1943b8b3e6dd423469716a15a8aabc8806fba4e9" },
  { name: "Zards", contractAddress: "0x91417bd88af5071ccea8d3bf3af410660e356b06" },
  { name: "Pixl Pals", contractAddress: "0xdd2da83d07603897b2eb80dc1f7a0b567ad1c2c6" },
  { name: "Stargirl Salon", contractAddress: "0x53e38a3bb5954cc7830bbc6f2520b61d01d95056" },
  { name: "Spunky", contractAddress: "0x624c9d78808b4911b459e6014de8a37730ce1681" },
  { name: "Mingles", contractAddress: "0x6579cfd742d8982a7cdc4c00102d3087f6c6dd8e" },
  { name: "OVISAURS", contractAddress: "0xa096af26affe37cc2a56ecf381b754a20b6ddf20" },
  { name: "Meebits Pins", contractAddress: "0x6d45bf0a7c9a3747f3d2e1c278ab81db89069837" },
  { name: "Bush Babies", contractAddress: "0x44af94ecacc4aba4a7a74f051d96b6113bff5702" },
  { name: "Petal Apes", contractAddress: "0x94bbdfd9b96cdc7da2a2ba1884ddbd8f58df974f" },
  { name: "Planet Xolo", contractAddress: "0x26ce70bf2a837b64ef76ccbd1a278314ee1de414" },
  { name: "Daizen", contractAddress: "0xbd8ff6628d745a3543b0d5f0861ff96d7aab11a4" },
  { name: "Nekito", contractAddress: "0x23abf38a6d3ad137c0b219b51243cf326ed66039" },
  { name: "Chumps", contractAddress: "0xe6b2b2daac8bfe8360229aeb3a242b0163ad4465" },
  { name: "DoodRillas", contractAddress: "0xf035a1530b13ad69ae770af9964837abfcc02364" },
  { name: "Froglings", contractAddress: "0xef90764efd9b9fea73c671b5a3f0827dc83b5c01" },
  { name: "Trenchers", contractAddress: "0x1b094a5b06ce05fe443e7cf0b5fdcd6673eb735d" },
  { name: "Pixelaped", contractAddress: "0x8115425550de116e360b9e284f6c21a801932b40" },
  { name: "Dojo Kidz", contractAddress: "0x9662a5827046fb122a501dde416294a0fe08bc3f" },
  { name: "MONKEES", contractAddress: "0x3f09fc57194809e5a02facc90dd7021a51819c0d" },
  { name: "STK", contractAddress: "0xfa24048955cf7699a50ec1d2abcb0cba89c08c38" },
  { name: "FrostByte", contractAddress: "0x5edb0b26939764933c1ecfd99ab9379dfb62f4ad" },
  { name: "DEGEN", contractAddress: "0x0e342f41e1b96532207f1ad6d991969f4b58e5a1" },
  { name: "Alternates", contractAddress: "0x2c612be322a3653d651a39746b44436de8841ace" },
  { name: "Rogue Bots", contractAddress: "0xa8015e953e84a810fc9ab2a436d65676aa33b3d7" },
  { name: "Not a Punks Cult", contractAddress: "0xfa1c20e0d4277b1e0b289dffadb5bd92fb8486aa" },
  { name: "Jungle Kingz", contractAddress: "0x7c36cfd4bb855db10d8bceabb32390e8dfe46e5b" },
  { name: "Drunkees", contractAddress: "0xe0036518ef30bafdd3b4b5e8bfe755496c3c0bca" },
  { name: "Blever Pass", contractAddress: "0x1504734c6e17ee446a65d987c239952e46fb28e5" },
  { name: "TokenGators", contractAddress: "0xd33edec311f8769c71f132a77f0c0796c22af1c5" },
  { name: "Chumpz", contractAddress: "0xa9a1d086623475595a02991664742e4a1cbafcb8" },
  { name: "DashKids", contractAddress: "0x7256de5b154e4242c989fa089c66f153f758335c" },
  { name: "Chainzilla", contractAddress: "0x247310daf50e96405b6e64eb4ea932169e4bb196" },
  { name: "Typical Tigers", contractAddress: "0xb2385c55bc447cedb9545558b7b92a4b6886de16" },
  { name: "Balloons", contractAddress: "0x52c929e6d282e1a69de46860f41a0a2d8ca30eca" },
  { name: "NightGlyders", contractAddress: "0x41232b4b2c6c1abe0238e590f4bd433c166a6b01" },
  { name: "DSNRS", contractAddress: "0x896be40d15d1dbfa4f4ff25a110f3ce770e07897" },
  { name: "Pwimates", contractAddress: "0x450a56db6d8c162c8b0450ba00d6325ffe6c6496" },
  { name: "Dong Socks", contractAddress: "0x4ae3c94b711b265c0abc60a07c3f7f9e81b8b93e" },
  { name: "EGG", contractAddress: "0xa0d77da1e690156b95e0619de4a4f8fc5e3a2266" },
  { name: "FADE", contractAddress: "0xd5d99061019fd0ccd8ce825c91d53fbf1dfab8fc" },
  { name: "Fiendz", contractAddress: "0xacfa101ece167f1894150e090d9471aee2dd3041" },
  { name: "Sh/apes", contractAddress: "0x6986748eb2e4b038c06ca6c916b72f02de906b80" },
  { name: "Hop-Starz", contractAddress: "0xbe0c4f7aef79e41463bcd4e20c66fda4e35a5a19" },
  { name: "RILLAZ", contractAddress: "0x8954f7a8eb01e94efb10d610837f115fe95aafb1" },
  { name: "GWAPES", contractAddress: "0xed6fc07a471f4dd1878440b0538617b4d0680852" },
  { name: "Foxy Fam", contractAddress: "0x312d0349c6b32fc4934e570c795a7bfe6fbf986b" },
  { name: "Flingers", contractAddress: "0x6461e7ec0c2b7490ecaba40916055242cdad236b" },
  { name: "Sloooths", contractAddress: "0x4c2ef2994ac84036f695be2e23e669fe5dd73526" },
  { name: "AlloPass", contractAddress: "0x88f1a6d167531adc34ab24c6b22a9e99bbd77e3f" },
  { name: "Ghost Machine", contractAddress: "0x593807746eecfa7e5dbe13d028b9bf8b71972c19" },
  { name: "Psilly Mutants", contractAddress: "0x57916244e65ec0425069ac819861b98875beca73" },
  { name: "Psilly Mutants V2", contractAddress: "0x4d1b97c4ab7bf20447d07731727d7515c5dea7be" },
  { name: "Monos", contractAddress: "0x64688e9e0f69631b347f749c2f9b445201af5498" },
  { name: "Alpha Dogs", contractAddress: "0x392eaa22706fd6c574571324fa16266ff1d32e05" },
  { name: "Battle Paws", contractAddress: "0x3e22ba4e9f3bbc02c8346b5287e6f9f4299087e1" },
  { name: "Doruzu", contractAddress: "0x125e213b5cfc84dbad82bedef7b2e28697f62b3c" },
  { name: "Rascals", contractAddress: "0xb79ac18ac5aaf7ccfee2834ac7932c31e2a92e46" },
  { name: "Yuppie Apes", contractAddress: "0xd88a5dbfc29442cdd41e62e90dab32a7a2466e6e" },
  { name: "JNKYZ", contractAddress: "0xfdb917b599ba8898325373b34454385489285c10" },
  { name: "Pape", contractAddress: "0x705b49346fd91a617f9386e8983a7e4db1a271b6" },
  { name: "Turtlez", contractAddress: "0xc26382ec39c1fc3c8beff8d91486af21cbcf95d6" },
  { name: "Bored On ApeChain", contractAddress: "0x80EAB3eD8f3c664827ac46dff9dd1758Ee402622" },
  { name: "Otterful Otters", contractAddress: "0x4e5913922b7ddf916c8d27d1016827f799687e66" },
  { name: "OtherEgg", contractAddress: "0x490ee1259725928c367f0d8d938b2237cc76e1d6" },
  { name: "Monktardio", contractAddress: "0x8fcf0a407c3a6f50a3f27b0528eaefb14c49222d" },
  { name: "Prime8s", contractAddress: "0xf0de01e6f7d67f2e82e86913abca7c1bd062a774" },
  { name: "Alien on Ape", contractAddress: "0x8A72a656487415Bf5984497F15cdFcf7488B538d" },
  { name: "Fisters", contractAddress: "0x3b0a9caaaa375bdec65a43e6bb827ff74ac16299" },
  { name: "Apelets", contractAddress: "0x776e46c866127af3b60cae6451954595414187a7" },
  { name: "LeGods", contractAddress: "0xad9951b55c675664d9619b46483e9f65a57ab5e6" },
  { name: "Forever Undead", contractAddress: "0x0178a9d0b0cba1b2ede3afdb6dd021db24ff4240" },
  // Otherside Feels collections (sticker packs)
  { name: "Otherside Feels 1", contractAddress: "0xfba8ea7b6bace05339124a08fcb0c7d448dcddc4", brand: "Yuga" },
  { name: "Otherside Feels 2", contractAddress: "0x91c737152df59db576fca16a41acadb71b0b758f", brand: "Yuga" },
  { name: "Otherside Feels 3", contractAddress: "0xc9bbac35307dcd6dd24bbae37862431fe0e8255b", brand: "Yuga" },
  { name: "Otherside Feels 4", contractAddress: "0x4f20552674bc7240b81bC718e1425019066BfA63", brand: "Yuga" },
];

// Get collection name by contract address (case-insensitive)
export function getCollectionName(contractAddress: string): string | undefined {
  const collection = KNOWN_COLLECTIONS.find(
    c => c.contractAddress.toLowerCase() === contractAddress.toLowerCase()
  );
  return collection?.name;
}

// Get all contract addresses as an array
export function getAllContractAddresses(): string[] {
  return KNOWN_COLLECTIONS.map(c => c.contractAddress);
}
