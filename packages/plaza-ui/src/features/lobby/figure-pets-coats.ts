import type { LobbyPet, LobbyPetCoat } from "@plaza/contracts";
import { lighten, shade } from "./figure-kit";

/** The colours a companion is drawn in. `accent` is the species' second colour: a beak, a mane, gills. */
export type Coat = { body: string; belly: string; dark: string; accent: string; stars: boolean };
type Named = readonly [name: string, body: string, belly: string, dark: string, accent: string];
type Species = Exclude<LobbyPet, "none">;

/** Each species' own four coats, in the order of `LOBBY_PET_COATS`: natural first. */
const COATS: Record<Species, readonly [Named, Named, Named, Named]> = {
  cat: [
    ["Ginger", "#ef9a45", "#fbe0b8", "#c4691f", "#f2a3b3"],
    ["Tuxedo", "#33313d", "#fbfaf6", "#1f1d26", "#f2a3b3"],
    ["Gray tabby", "#a3acb8", "#eef1f5", "#6d7786", "#f2a3b3"],
    ["Siamese", "#f1e2cb", "#fffaf0", "#6b4b3a", "#8fc7ef"],
  ],
  dog: [
    ["Brown", "#b98049", "#f0d6ad", "#7a4a24", "#e8606f"],
    ["Golden", "#eebb62", "#fff1d2", "#c98a2e", "#e8606f"],
    ["Black", "#3b3842", "#cfa06c", "#24222a", "#e8606f"],
    ["Dalmatian", "#fbfaf6", "#ffffff", "#33313d", "#e8606f"],
  ],
  duck: [
    ["Yellow", "#fbd84a", "#fff0a8", "#e0ad1c", "#f58b2a"],
    ["White", "#fbfaf6", "#ffffff", "#d5dae3", "#f58b2a"],
    ["Mallard", "#a58a6c", "#e6d8c4", "#2f8a5b", "#f2b72e"],
    ["Blue", "#8fbfe0", "#e2f2fb", "#5b8fb8", "#f58b2a"],
  ],
  bot: [
    ["Steel", "#aeb8c4", "#d5dce5", "#66717f", "#3ad2f5"],
    ["Orange", "#ff9147", "#ffd2ab", "#b8541a", "#fff27a"],
    ["White", "#f4f6fa", "#ffffff", "#8a93a3", "#7cf2a8"],
    ["Black", "#3a3f4c", "#5a6172", "#1f2430", "#ff5d6c"],
  ],
  rabbit: [
    ["White", "#f7f3ec", "#ffffff", "#d3c9ba", "#f2a3b3"],
    ["Brown", "#b98a62", "#f3e2cd", "#87603d", "#f2a3b3"],
    ["Gray", "#a9b0bb", "#eff2f6", "#767f8d", "#f2a3b3"],
    ["Black", "#3b3842", "#b9b3c4", "#24222a", "#f2a3b3"],
  ],
  fox: [
    ["Red", "#ee7a2e", "#fdf3e2", "#47291a", "#f2a3b3"],
    ["Arctic", "#eef3f8", "#ffffff", "#9fb0c4", "#f2a3b3"],
    ["Silver", "#6c7482", "#e3e7ee", "#2b2f3a", "#f2a3b3"],
    ["Fennec", "#f2cf9a", "#fffaf0", "#b98a52", "#f2a3b3"],
  ],
  penguin: [
    ["Classic", "#2d3546", "#fbfaf6", "#171c28", "#ffa02e"],
    ["Emperor", "#25303f", "#fdf6df", "#141a24", "#ffc93c"],
    ["Fairy blue", "#5d8fc4", "#fbfaf6", "#3a6596", "#f7a1b3"],
    ["Chocolate", "#7a5742", "#fbf1e2", "#513627", "#ffa02e"],
  ],
  slime: [
    ["Green", "#6dd07a", "#b9f0b8", "#3a9a52", "#2e6e3a"],
    ["Blue", "#5fb6f2", "#c1e6fd", "#2f7fc0", "#1f5b8f"],
    ["Pink", "#ff95bd", "#ffd6e6", "#d65a8a", "#a33a66"],
    ["Honey", "#ffc34a", "#ffe9ae", "#d98e1a", "#9a5f0c"],
  ],
  frog: [
    ["Green", "#74c152", "#eaf5b4", "#478f2f", "#f58ca3"],
    ["Tomato", "#ee6a4a", "#ffe0c2", "#b53f28", "#ffb199"],
    ["Blue dart", "#3d86e0", "#bfe0ff", "#1f3f8f", "#1c2140"],
    ["Honey", "#e6b84a", "#fff2c6", "#ad7f1c", "#f58ca3"],
  ],
  turtle: [
    ["Olive", "#9ace74", "#e4f2c4", "#9b6632", "#d9ad5a"],
    ["Sea", "#6cc4b4", "#d9f4ec", "#2f7f86", "#9be0cf"],
    ["Sand", "#e6cf9a", "#fbf1d6", "#8a7a52", "#d6bd84"],
    ["Ruby", "#8fb870", "#e4f2c4", "#a83c3c", "#e88a6a"],
  ],
  owl: [
    ["Brown", "#9c7048", "#f3e0bb", "#6d4a2c", "#ffc22e"],
    ["Snowy", "#f7f5f0", "#ffffff", "#b9b4ab", "#ffc22e"],
    ["Barn", "#e0a964", "#fff6e6", "#a8733a", "#33313d"],
    ["Night", "#4b4f78", "#c9cbea", "#30335a", "#ffd86b"],
  ],
  ghost: [
    ["Pale", "#eaf0ff", "#ffffff", "#b4c0e8", "#f7a9c0"],
    ["Mint", "#d2f7e6", "#f4fffa", "#8fd3b6", "#f7a9c0"],
    ["Peach", "#ffe0d0", "#fff6f0", "#edab8e", "#f58ca3"],
    ["Lilac", "#e2d6ff", "#f7f2ff", "#b09be6", "#f7a9c0"],
  ],
  dragon: [
    ["Red", "#e2574a", "#ffdca0", "#a83246", "#ffc53a"],
    ["Jade", "#3fb48a", "#e2f6c4", "#1f7a66", "#ffd166"],
    ["Frost", "#7fc0ee", "#eaf7ff", "#3f7fc0", "#ffffff"],
    ["Shadow", "#4c4666", "#cbbdf0", "#2d2942", "#c58bff"],
  ],
  snail: [
    ["Coral", "#e2cdb0", "#f5e8d4", "#e07f5e", "#fbd0b0"],
    ["Blue shell", "#d9d2c4", "#f2eee4", "#4f8fcf", "#bfe0f7"],
    ["Mint shell", "#e8d8bc", "#f8efdc", "#4fb58c", "#c9f0dc"],
    ["Candy shell", "#f1d3c8", "#fbeae2", "#d6568f", "#ffd0e4"],
  ],
  chick: [
    ["Yellow", "#ffe05a", "#fff3b0", "#eab92a", "#f58b2a"],
    ["Brown", "#c8945a", "#f2dcb8", "#8f6233", "#f2a53a"],
    ["Black", "#4a4650", "#d9d3c8", "#2f2c36", "#f2a53a"],
    ["Pink", "#ffb3cb", "#ffe2ec", "#e07a9e", "#f58b2a"],
  ],
  hamster: [
    ["Golden", "#eeae66", "#fdf1df", "#bd7a37", "#f2a3b3"],
    ["Cream", "#f8e6c6", "#fffaf0", "#d6b987", "#f2a3b3"],
    ["Gray", "#aab0ba", "#f4f6f9", "#7a828f", "#f2a3b3"],
    ["Cocoa", "#8c6246", "#f0dcc4", "#5f3f2b", "#f2a3b3"],
  ],
  hedgehog: [
    ["Brown", "#ecd6b4", "#fbf0dd", "#84603f", "#f2a3b3"],
    ["Snow", "#f7e8d6", "#fffaf2", "#cfc4b6", "#f2a3b3"],
    ["Dark", "#dcbf9a", "#f3e2c8", "#433c42", "#f2a3b3"],
    ["Rose", "#fbe0d2", "#fff5ee", "#c8708a", "#f58ca3"],
  ],
  capybara: [
    ["Brown", "#ad7a4e", "#cf9f72", "#7a5231", "#ff8a24"],
    ["Honey", "#d0a062", "#eac694", "#97703a", "#ff8a24"],
    ["Dark", "#7a5a44", "#a07d63", "#523a2b", "#ff8a24"],
    ["Red", "#bb6a45", "#dd9a72", "#83432a", "#8fc93a"],
  ],
  axolotl: [
    ["Pink", "#ffb0cc", "#ffe0ec", "#ea7fa6", "#f0487f"],
    ["Wild", "#7d7a5c", "#b9b590", "#565339", "#a0553f"],
    ["Golden", "#ffd46a", "#fff0c0", "#dba72c", "#ff8f5a"],
    ["Blue", "#8fb4e8", "#d9e8fb", "#5a80bd", "#5a4fd0"],
  ],
  jellyfish: [
    ["Lilac", "#dccffd", "#f4eeff", "#a48be8", "#b79cf5"],
    ["Aqua", "#b8f0f2", "#e8fdfd", "#5fc4cc", "#7adfe4"],
    ["Rose", "#ffc6da", "#ffecf3", "#e587a8", "#ff9fc0"],
    ["Amber", "#ffd9a0", "#fff3dd", "#e2a24c", "#ffbf6a"],
  ],
  phoenix: [
    ["Fire", "#f4552f", "#ffc65a", "#c4302f", "#ffd84a"],
    ["Blue flame", "#3f8ff0", "#a8e4ff", "#2557b8", "#d2f6ff"],
    ["Violet", "#9a56e0", "#efb8ff", "#6431a8", "#ffd0f4"],
    ["Emerald", "#26b07a", "#c4f7b8", "#157a5c", "#f2ff9a"],
  ],
  corgi: [
    ["Red", "#eda04e", "#fffaf0", "#c4742a", "#f2a3b3"],
    ["Tricolour", "#3d3a44", "#fbfaf6", "#25232b", "#d98a45"],
    ["Sable", "#c27a42", "#fff1dc", "#6e4327", "#f2a3b3"],
    ["Fawn", "#f4cf95", "#fffaf0", "#cd9c58", "#f2a3b3"],
  ],
  lamb: [
    ["White", "#fbf8f1", "#ffffff", "#4b4450", "#f2a3b3"],
    ["Cream", "#f7e6c4", "#fff6e2", "#a57a52", "#f2a3b3"],
    ["Black", "#4a4650", "#6a6472", "#e8d5bd", "#f2a3b3"],
    ["Strawberry", "#ffc6d6", "#ffe6ee", "#8f4f62", "#f58ca3"],
  ],
  raccoon: [
    ["Gray", "#98a1ae", "#eff2f6", "#3a3f4b", "#f2a3b3"],
    ["Brown", "#a98a6a", "#f3e6d4", "#4f3b2c", "#f2a3b3"],
    ["Blonde", "#e6cc9e", "#fffaf0", "#9b7a4c", "#f2a3b3"],
    ["Dark", "#5f6472", "#d4d9e2", "#23262f", "#f2a3b3"],
  ],
  "red-panda": [
    ["Russet", "#cf5f30", "#fff4e4", "#47251a", "#f4b07a"],
    ["Copper", "#e58a3c", "#fff6e8", "#6b3519", "#ffd09a"],
    ["Plum", "#9d4a5c", "#fbeaea", "#3d1c2a", "#e2a0a8"],
    ["Snow", "#eee3d6", "#ffffff", "#7a5a48", "#f0c8a0"],
  ],
  panda: [
    ["Classic", "#fbfaf6", "#ffffff", "#2b2932", "#f2a3b3"],
    ["Brown", "#fbf2e2", "#ffffff", "#7a5238", "#f2a3b3"],
    ["Indigo", "#f4f4fc", "#ffffff", "#3a4390", "#f2a3b3"],
    ["Rose", "#fff6f6", "#ffffff", "#b84e70", "#f58ca3"],
  ],
  otter: [
    ["Brown", "#96694a", "#ecd5b8", "#694530", "#7fc4e8"],
    ["River", "#6f5a4e", "#d9cabb", "#493a32", "#7fc4e8"],
    ["Cream", "#dcc3a0", "#fbf3e4", "#a98a62", "#7fc4e8"],
    ["Slate", "#6d7a8c", "#dbe3ec", "#465161", "#7fc4e8"],
  ],
  bee: [
    ["Honey", "#ffc93c", "#fff0b8", "#33291f", "#e8f6ff"],
    ["Bumble", "#f2a02e", "#fff6e0", "#231f1c", "#e8f6ff"],
    ["Berry", "#f7a1c4", "#ffe4ef", "#5a2745", "#fbeaff"],
    ["Sky", "#8fd0f5", "#e6f7ff", "#24405f", "#ffffff"],
  ],
  komodo: [
    ["Earth", "#8a8a5e", "#d6cfa0", "#5c5b3c", "#f2607a"],
    ["Sand", "#cfae72", "#f2e2ba", "#93763f", "#f2607a"],
    ["Slate", "#6f7f86", "#c7d3d6", "#48565c", "#f2607a"],
    ["Jungle", "#5f9e5a", "#d8eab0", "#3a6b3a", "#f2607a"],
  ],
  forklift: [
    ["Yellow", "#ffc12e", "#ffe08a", "#2f333d", "#e2574a"],
    ["Orange", "#ff7f32", "#ffb98a", "#2f333d", "#3a86ff"],
    ["Blue", "#3f7fdc", "#9cc2f5", "#262b36", "#ffc12e"],
    ["Green", "#3fae6a", "#a4e0ba", "#26322c", "#ffc12e"],
  ],
  "paradise-bird": [
    ["Lesser", "#9a4a2e", "#ffd447", "#5f2a1c", "#2fae78"],
    ["Red", "#c0392f", "#ff8a6a", "#7a1f22", "#ffd447"],
    ["Blue", "#2a6fc8", "#8fd0ff", "#173f7f", "#f7f7ff"],
    ["King", "#d4371f", "#fff3e4", "#8c1c18", "#3aa0e0"],
  ],
  pig: [
    ["Pink", "#f8b4bf", "#ffdfe3", "#dd8496", "#ef8fa2"],
    ["Black", "#4b454f", "#7d7482", "#2e2a33", "#c78f98"],
    ["Ginger", "#d98a52", "#f3c79c", "#a9602f", "#eba38a"],
    ["Spotted", "#fbe6e0", "#ffffff", "#5b525c", "#f2a3b3"],
  ],
  "mouse-deer": [
    ["Kancil", "#c07f4a", "#fdf3e2", "#6e4327", "#2b2932"],
    ["Silver", "#a59c94", "#f6f3ee", "#5f5750", "#2b2932"],
    ["Honey", "#dfae68", "#fff6e2", "#97682f", "#2b2932"],
    ["Dusk", "#7d5a4c", "#f1ddca", "#482f28", "#2b2932"],
  ],
  crab: [
    ["Red", "#e8573f", "#ffd0a8", "#a93428", "#fff2dc"],
    ["Blue", "#4a90d9", "#cfe8fb", "#2a5f9c", "#fff2dc"],
    ["Coconut", "#8a6250", "#e2c3a4", "#563a2f", "#f2dcb8"],
    ["Ghost crab", "#f1dfbd", "#fffaf0", "#c4a673", "#fff6e8"],
  ],
  monkey: [
    ["Macaque", "#a3835f", "#f2d3b0", "#6b5038", "#f2a3b3"],
    ["Capuchin", "#4a3a34", "#f7e3c6", "#2b211e", "#f2a3b3"],
    ["Golden", "#eaa04a", "#ffe6c4", "#b16a20", "#f2a3b3"],
    ["Silver", "#a4aab3", "#f3ded0", "#666d78", "#f2a3b3"],
  ],
  parrot: [
    ["Macaw", "#e2392f", "#ffd447", "#2f7fd6", "#33313d"],
    ["Nuri", "#3fae52", "#ffe27a", "#d63a2f", "#f28a2a"],
    ["Blue and gold", "#3a8be0", "#ffcf3f", "#1f5aa8", "#33313d"],
    ["Cockatoo", "#fbf8f1", "#fff3b0", "#e6dcc4", "#4a4650"],
  ],
  snake: [
    ["Tree viper", "#5cb85a", "#e6f4a6", "#2f7f3c", "#f2607a"],
    ["Coral", "#ee5a3f", "#fff3d8", "#2b2932", "#f2607a"],
    ["Python", "#caa468", "#f6e7c4", "#7a5230", "#f2607a"],
    ["Sea krait", "#7fb6d8", "#eef8fd", "#2b3f5c", "#f2607a"],
  ],
  bat: [
    ["Brown", "#8a6148", "#d9b896", "#543a2e", "#f2a3b3"],
    ["Flying fox", "#d98b45", "#f7d3a0", "#3a2d2a", "#e8a06a"],
    ["Night", "#5a5478", "#b9b0dc", "#322d4c", "#f2a3b3"],
    ["Snow", "#f3efe8", "#ffffff", "#b5aaa0", "#f2a3b3"],
  ],
  elephant: [
    ["Gray", "#a3aab8", "#d6dbe3", "#717a8b", "#f4b6c2"],
    ["Sumatran", "#a08c80", "#d8c8bc", "#6d5a50", "#f2a99a"],
    ["Sky", "#9cc6ea", "#dff0fc", "#5f93c2", "#f7b8cc"],
    ["Rose", "#f2b8c6", "#ffe4ea", "#c77f94", "#ff8fab"],
  ],
  cassowary: [
    ["Papua", "#33323e", "#4a4858", "#1f1e27", "#3a86d8"],
    ["Chestnut", "#6b4632", "#8b6148", "#432a1d", "#3fa0c8"],
    ["Slate", "#6a7386", "#929bad", "#454d5e", "#5a6ee0"],
    ["Violet", "#5b4a78", "#7d6a9e", "#392e50", "#2fae9a"],
  ],
  "sugar-glider": [
    ["Gray", "#a5acb8", "#f6f1e6", "#4a4c58", "#f2a3b3"],
    ["Cinnamon", "#c4895a", "#fdeed8", "#7a4a2a", "#f2a3b3"],
    ["Leucistic", "#fbf8f1", "#ffffff", "#d9cfc0", "#f2a3b3"],
    ["Mosaic", "#6c7382", "#fdfcf8", "#33353f", "#f2a3b3"],
  ],
  tarsier: [
    ["Brown", "#b58a5e", "#f0dcbc", "#7a5636", "#ffb52e"],
    ["Gray", "#9da3ad", "#eceff3", "#656c78", "#ff9f2e"],
    ["Rust", "#cf7a45", "#fbdcb8", "#8f4a22", "#ffd23f"],
    ["Dark", "#5f5450", "#c9b8a8", "#3a3230", "#8fd14f"],
  ],
  chameleon: [
    ["Leaf", "#6cc04a", "#e4f5a8", "#3a8a34", "#ffc93c"],
    ["Teal", "#33b5a2", "#c6f4e4", "#1b7c74", "#ff8f5a"],
    ["Panther", "#ef6a4a", "#ffe0a6", "#b2382f", "#3fc0d8"],
    ["Dusk", "#8a6fd0", "#e4d8fb", "#5a429a", "#ffd166"],
  ],
  octopus: [
    ["Coral", "#f2705a", "#ffd2bd", "#b9443a", "#ffe6da"],
    ["Violet", "#9a6ad8", "#e6d3fb", "#653fa0", "#f3e8ff"],
    ["Blue ring", "#f0c65a", "#fff1c4", "#b38a24", "#2f7fe0"],
    ["Deep sea", "#4a6fc4", "#c4d8fb", "#2b4688", "#e2ecff"],
  ],
  "robot-vacuum": [
    ["White", "#f1f3f7", "#ffffff", "#8b94a4", "#3ad2f5"],
    ["Black", "#3b404c", "#5b6272", "#1f232d", "#7cf2a8"],
    ["Red", "#e2473a", "#ff9a8a", "#7f221c", "#fff27a"],
    ["Mint", "#9fdcc4", "#e2f8ef", "#4b8f79", "#ff8fb0"],
  ],
  cactus: [
    ["Green", "#5fb35a", "#a6dc8a", "#2f7a3e", "#d9774a"],
    ["Blue", "#6aaeb0", "#b6e0d8", "#35707a", "#e9c46a"],
    ["Moon", "#ff7a59", "#ffc29a", "#c0432c", "#4c9a58"],
    ["Golden", "#c9c04a", "#f0eb9a", "#8a8420", "#7f8fd6"],
  ],
  snowman: [
    ["Snow", "#f8fbff", "#ffffff", "#b9cbe2", "#ff8a24"],
    ["Ice", "#cdeafb", "#f0faff", "#86b9dc", "#ff8a24"],
    ["Es campur", "#ffd6e2", "#fff3f7", "#e394ae", "#7fc94a"],
    ["Mud", "#c7a98a", "#ecd9c2", "#8c6e52", "#ff8a24"],
  ],
  gingerbread: [
    ["Ginger", "#c9803f", "#fff6ea", "#8f5426", "#e5486d"],
    ["Dark spice", "#7f4a2c", "#ffeeda", "#532d19", "#7fc94a"],
    ["Honey", "#e2ab58", "#fffaf0", "#ad7626", "#3f8fe0"],
    ["Pandan", "#8fbf63", "#fbfff2", "#5b8a38", "#ff7f9f"],
  ],
  pumpkin: [
    ["Orange", "#f58a2a", "#ffb45e", "#bf5a14", "#ffe27a"],
    ["White", "#f6efe0", "#ffffff", "#c9b998", "#ffc65a"],
    ["Green", "#7fa650", "#b4d184", "#4d7430", "#fff08a"],
    ["Midnight", "#4d4468", "#7a6d9c", "#2b2540", "#a6ff7a"],
  ],
  wayang: [
    ["Gold", "#e6b23c", "#fff0b8", "#6b3a1e", "#c4362e"],
    ["Black", "#3a3340", "#d9b24a", "#211c26", "#d8443a"],
    ["Red", "#cf4a34", "#ffdc8a", "#6d1f1a", "#2f7f6a"],
    ["Green", "#4f9a6a", "#ffe08a", "#25523a", "#d8443a"],
  ],
  golem: [
    ["Stone", "#a7adb5", "#d3d8de", "#6d747f", "#6fd08a"],
    ["Andesite", "#6d7078", "#9da1aa", "#45484f", "#ffb14a"],
    ["Terracotta", "#cf8056", "#eeb48e", "#8f4e30", "#7fd6e0"],
    ["Moss", "#8b9c78", "#bccaa6", "#5a6a4a", "#ffe27a"],
  ],
  shiba: [
    ["Red", "#e8924a", "#fff4e2", "#b5642a", "#fffaf0"],
    ["Black and tan", "#3b3540", "#f6d9b4", "#26222b", "#e0a064"],
    ["Cream", "#f6e3c4", "#fffaf0", "#d2b184", "#ffffff"],
    ["Sesame", "#a8765a", "#f8e6d0", "#54404a", "#fff4e2"],
  ],
  poodle: [
    ["White", "#fbf6ee", "#ffffff", "#dccfc0", "#ff8fb0"],
    ["Apricot", "#efb27a", "#fbdcb8", "#c4824a", "#6fc3e8"],
    ["Chocolate", "#7a4f3a", "#a07258", "#52301f", "#ffc93c"],
    ["Silver", "#aab0bd", "#d3d8e2", "#767d8d", "#e86a7e"],
  ],
  persian: [
    ["Cream", "#f7e6cc", "#fffaf2", "#bf8a58", "#f2a33c"],
    ["Silver", "#c9ced8", "#f3f5f9", "#939bab", "#58b86a"],
    ["Smoke", "#6e6a78", "#a9a5b4", "#46434f", "#f2a33c"],
    ["Golden", "#e2a862", "#fbe0b8", "#a86f34", "#4fb58a"],
  ],
  siamese: [
    ["Seal", "#f3e4cf", "#fff8ec", "#4e3a36", "#4aa3e8"],
    ["Blue", "#e6e9ef", "#ffffff", "#7687a3", "#4f9fe8"],
    ["Lilac", "#f3e7e8", "#fffafa", "#b79aa6", "#6c9ff0"],
    ["Flame", "#fcefdc", "#fffaf2", "#e0905a", "#58aef0"],
  ],
  "guinea-pig": [
    ["Tricolour", "#f6ead6", "#fff8ec", "#b86a35", "#4a3a38"],
    ["Ginger", "#d98a4a", "#ffe6c6", "#a85f28", "#fff4e2"],
    ["Black and white", "#3d3942", "#ffffff", "#27242c", "#f6f2ea"],
    ["Silver", "#b2b5bf", "#f2f3f6", "#7c808d", "#ffffff"],
  ],
  lovebird: [
    ["Peach-faced", "#6cc65a", "#a5e07c", "#2f8f58", "#ff8f70"],
    ["Blue masked", "#5cb0ea", "#bfe4fb", "#2f6fb4", "#f6f8ff"],
    ["Lutino", "#ffdc4f", "#fff2a6", "#f0a92e", "#ff7f5a"],
    ["Violet", "#8f74dc", "#d4c5fb", "#5a42a8", "#ffe9f2"],
  ],
  cockatiel: [
    ["Gray", "#99a1ae", "#d6dbe3", "#5f6777", "#ffe873"],
    ["Lutino", "#fdf3cf", "#fffbea", "#e9cf7a", "#ffe14a"],
    ["Cinnamon", "#bfa08a", "#e8d6c6", "#8d6c56", "#ffe873"],
    ["Pearl", "#d8d3cc", "#fbf8f2", "#8c8791", "#ffe14a"],
  ],
  goldfish: [
    ["Gold", "#ff9a2e", "#ffd58a", "#e8641c", "#ffc46a"],
    ["Red cap", "#fdfaf4", "#ffffff", "#e8402f", "#ffd2c4"],
    ["Calico", "#ffb46a", "#fff3e2", "#3f4a66", "#ffe0b8"],
    ["Black moor", "#4a4652", "#7f7a8c", "#2c2932", "#9a94a8"],
  ],
  gecko: [
    ["Leopard", "#f7cf5a", "#fff3cf", "#6a4a3a", "#f0a24a"],
    ["Tokay", "#7fb0c4", "#dff0f2", "#e0643a", "#f2b04a"],
    ["Mint", "#8fdcae", "#eafbe8", "#3f9a72", "#ffd166"],
    ["Blizzard", "#ece8f2", "#ffffff", "#b3a9c8", "#f2a3b3"],
  ],
  ferret: [
    ["Sable", "#cdb090", "#f8ecd8", "#5a4336", "#f2a3b3"],
    ["Albino", "#fcf6e8", "#ffffff", "#e6d5b4", "#f2a3b3"],
    ["Silver", "#b9bcc6", "#f1f2f6", "#6d707e", "#f2a3b3"],
    ["Chocolate", "#a97a58", "#f4dfc4", "#5c3724", "#f2a3b3"],
  ],
  pony: [
    ["Chestnut", "#c47a44", "#f0c89a", "#8a4a24", "#ffe6ba"],
    ["Dapple", "#c2c7d0", "#eef0f4", "#7f8796", "#5a6070"],
    ["Palomino", "#ecbf6e", "#fbe6b8", "#b98436", "#fffaf0"],
    ["Bay", "#8c5636", "#c08a62", "#54301e", "#2f2728"],
  ],
  lion: [
    ["Gold", "#edb75e", "#ffe9bf", "#a85a26", "#c9762f"],
    ["White", "#f8f0de", "#ffffff", "#cbb48c", "#e2cfa6"],
    ["Dark mane", "#dba355", "#fbe0b0", "#4e342c", "#6d4634"],
    ["Red", "#dd8a4c", "#fbd8ae", "#8c3a22", "#b34e2a"],
  ],
  tiger: [
    ["Orange", "#f3933a", "#fff4e0", "#33272c", "#fff9ef"],
    ["White", "#f8f5f0", "#ffffff", "#4a4550", "#ffffff"],
    ["Golden", "#f6c677", "#fff7e4", "#b06a34", "#fff9ef"],
    ["Night", "#565a78", "#c5c8dc", "#25263a", "#dfe2f2"],
  ],
  giraffe: [
    ["Savanna", "#f8d58c", "#fff3d6", "#b8703a", "#7a4a2a"],
    ["Dark", "#e9c08a", "#fbe8cc", "#7c4426", "#4e2c1c"],
    ["Pale", "#fbeccb", "#fffaf0", "#d9a464", "#a5753e"],
    ["Rose", "#fbd3c6", "#fff1ea", "#d17f7a", "#9c5358"],
  ],
  zebra: [
    ["Plains", "#fbf9f5", "#ffffff", "#33313d", "#57545f"],
    ["Maneless", "#f2eadd", "#fffaf0", "#6b4c3e", "#8a6a58"],
    ["Blue", "#eaf3fb", "#ffffff", "#41608f", "#6a87b0"],
    ["Sunset", "#fff0e0", "#fffaf4", "#d0603e", "#e88f66"],
  ],
  hippo: [
    ["River", "#9d8fa6", "#f0bcc0", "#6f6279", "#f5a8b4"],
    ["Slate", "#8592a4", "#d5cad4", "#596577", "#f0b0ba"],
    ["Rosy", "#e2a0ac", "#fbd6d6", "#b06a7c", "#ff9fb0"],
    ["Mud", "#a08672", "#e2c4b0", "#6e5644", "#eeaaa0"],
  ],
  rhino: [
    ["Gray", "#a3a7af", "#d2d5da", "#6f737e", "#efe6d2"],
    ["Sand", "#c9b291", "#ead9bf", "#917a58", "#fbf2dc"],
    ["White", "#dcdde0", "#f6f6f7", "#9b9ea6", "#f6ecd6"],
    ["Dusk", "#7f7a94", "#b9b3cc", "#534e68", "#f0e4cf"],
  ],
  bear: [
    ["Honey", "#b87a48", "#e8bd8c", "#7a4a2a", "#f6e2c4"],
    ["Black", "#48434e", "#c9a27c", "#2c2932", "#f2ead8"],
    ["Spirit", "#f6ead2", "#fffaf0", "#cdb48c", "#ffffff"],
    ["Chestnut", "#94512f", "#d99c70", "#5d2e18", "#f3d9b6"],
  ],
  gorilla: [
    ["Black", "#4a4753", "#8d8794", "#2d2b35", "#a8a2ae"],
    ["Silverback", "#565563", "#a39eac", "#34333f", "#d8dbe4"],
    ["Brown", "#6b4c3e", "#a78a7a", "#43302a", "#a98f80"],
    ["Blue", "#4c5c80", "#8d9ab8", "#2f3a56", "#c6d2ec"],
  ],
  orangutan: [
    ["Rust", "#d9702f", "#f0b088", "#a04a1c", "#8a6a5c"],
    ["Amber", "#eb9a45", "#fbd0a0", "#b4662a", "#8f6e5e"],
    ["Mahogany", "#9c4628", "#d99a78", "#65281a", "#7a5a50"],
    ["Honey", "#f0bd72", "#fde3ba", "#bd8240", "#9c7c66"],
  ],
  kangaroo: [
    ["Red", "#cf8250", "#fde4c6", "#8e4e2c", "#f6b8a4"],
    ["Gray", "#a0a3ad", "#eceef2", "#696d79", "#f2b8b8"],
    ["Brown", "#94694c", "#e8ccae", "#5c3d2a", "#eeb0a0"],
    ["White", "#f7eee2", "#ffffff", "#cdb9a2", "#f6bcb4"],
  ],
  koala: [
    ["Gray", "#a4abb9", "#f1f3f7", "#6f7788", "#3a3843"],
    ["Brown", "#a8907f", "#f1e6da", "#75604f", "#3b302c"],
    ["Silver", "#ccd2dc", "#ffffff", "#929aab", "#474552"],
    ["Lavender", "#b3a8d0", "#f0ecfa", "#7e719f", "#413a55"],
  ],
  crocodile: [
    ["River", "#6f9a54", "#e6e7a8", "#456b38", "#f3f0cf"],
    ["Mud", "#927b55", "#ebddb4", "#604f33", "#f5ecd0"],
    ["Albino", "#fbf0dc", "#fffdf6", "#e0bf94", "#fff6e2"],
    ["Blue", "#5a93a4", "#d2ecd8", "#366070", "#f0f6dc"],
  ],
  flamingo: [
    ["Pink", "#ff8fa8", "#ffc4cf", "#e4557a", "#ff6f88"],
    ["Coral", "#ff7f5e", "#ffc2a8", "#d6472f", "#ff9a6a"],
    ["White", "#fff1f1", "#ffffff", "#f2b6c0", "#ff9fae"],
    ["Lilac", "#c79af0", "#e8d4fb", "#8c5ac8", "#e08ad8"],
  ],
  peacock: [
    ["India blue", "#2f6fd6", "#4fa0ee", "#1c3f92", "#2fae7a"],
    ["Green", "#2f9a72", "#7fd29a", "#1a5c4a", "#c8c23e"],
    ["White", "#fbfbfd", "#ffffff", "#cfd6e6", "#f0f3fb"],
    ["Purple", "#7a48c4", "#a983e8", "#472487", "#3fb0a8"],
  ],
  sloth: [
    ["Brown", "#b59a7a", "#f3e4c8", "#6f563f", "#8fae6a"],
    ["Gray", "#a5a198", "#efeadd", "#5f5b56", "#93b27a"],
    ["Cream", "#e8d4b0", "#fff6e2", "#96784f", "#a9c27f"],
    ["Cocoa", "#86634c", "#e6cbb0", "#4b3428", "#86a864"],
  ],
  unicorn: [
    ["Moonlight", "#fbf8ff", "#ffe9f4", "#8cc8f0", "#ff9ecb"],
    ["Mint", "#eefcf4", "#fff0f6", "#7fd6b4", "#ffb27a"],
    ["Lilac", "#efe4fd", "#fff2fb", "#8f7ae0", "#ffa8d6"],
    ["Midnight", "#5a5486", "#cbb8ee", "#8fe0ef", "#ff9ede"],
  ],
  pegasus: [
    ["Sky", "#e9f3ff", "#ffffff", "#7fa8e6", "#f2c25a"],
    ["Snow", "#ffffff", "#f4f6fb", "#b9c4dc", "#d9a94a"],
    ["Dusk", "#7c7aa8", "#d9d2ee", "#4a4778", "#f2b8c8"],
    ["Dawn", "#ffe6da", "#fffaf4", "#f09a86", "#e8b45a"],
  ],
  "t-rex": [
    ["Fern", "#7fae62", "#f2ecb8", "#4c7a44", "#ff8f5a"],
    ["Rust", "#c9764a", "#f8dcb0", "#8a4326", "#ffd166"],
    ["Slate", "#7b8ba0", "#e4e8ea", "#4c5a70", "#ff9f7a"],
    ["Sand", "#dcb876", "#fff2d2", "#a67c42", "#e8643c"],
  ],
  triceratops: [
    ["Clay", "#c98f6a", "#f6e0c4", "#8c5638", "#ff9a7a"],
    ["Teal", "#5fa8a0", "#e0f4ea", "#2f6e70", "#ffc46b"],
    ["Violet", "#9a86c4", "#ece2fb", "#604c8c", "#ff9ec0"],
    ["Moss", "#93a562", "#eef0c8", "#5c6c38", "#ffb45a"],
  ],
  kaiju: [
    ["Plum", "#75618f", "#f0dcae", "#473a63", "#ff9550"],
    ["Moss", "#6f8a5c", "#f2e8b4", "#41583a", "#f06a8a"],
    ["Clay", "#b06a54", "#f8dcb8", "#6e3a30", "#6fd6b8"],
    ["Ash", "#6c7080", "#dfe0e4", "#3e4250", "#ffc24a"],
  ],
  griffin: [
    ["Gold", "#dca356", "#fff6e4", "#8a5a32", "#f2b13a"],
    ["Silver", "#a8b0c0", "#ffffff", "#5c6680", "#f0b94a"],
    ["Dark", "#6a5448", "#efdcc4", "#3a2c28", "#e89a3a"],
    ["Sunset", "#e8855a", "#fff0dc", "#9a3f38", "#ffd05a"],
  ],
  "nine-tailed-fox": [
    ["White", "#fbf6f4", "#ffffff", "#f0b8c8", "#e2566e"],
    ["Flame", "#ef8a4a", "#fff2e0", "#b8432e", "#ffd05a"],
    ["Night", "#4c4666", "#d8cdf0", "#8f7ae6", "#b9a2ff"],
    ["Silver", "#c3cad8", "#ffffff", "#7c88a4", "#6fb4f0"],
  ],
  kraken: [
    ["Deep", "#3f7f94", "#a8dcd8", "#25506a", "#f7b48a"],
    ["Ruby", "#b8485e", "#f6c0b4", "#742a44", "#ffd7a0"],
    ["Ink", "#4b4a78", "#b0aede", "#2c2a50", "#8fe6d8"],
    ["Sea glass", "#6fbf9e", "#e2fbea", "#3a806e", "#fff0b8"],
  ],
  garuda: [
    ["Royal", "#b3402f", "#fff4dc", "#7c2a2a", "#f0b13a"],
    ["Emerald", "#2f8a6a", "#fff6dc", "#1d5a4a", "#f0b13a"],
    ["Indigo", "#3f4f9a", "#fdf4e0", "#28336a", "#f0b13a"],
    ["Golden", "#e6a83c", "#fff8e4", "#a8642a", "#d8342f"],
  ],
  barongsai: [
    ["Red", "#e23a34", "#fff6e4", "#3a2a34", "#ffc93c"],
    ["Gold", "#ffc23a", "#fffaf0", "#5a3324", "#e8483a"],
    ["Green", "#3aa66a", "#fffbe8", "#24443a", "#ffd23f"],
    ["Pink", "#ff86a8", "#fff6fa", "#6b3450", "#8fe0d4"],
  ],
  "ondel-ondel": [
    ["Red face", "#e8483f", "#f2917c", "#3f5fa8", "#ffd23f"],
    ["White face", "#5fa8e6", "#fff4ea", "#d8465a", "#ffd23f"],
    ["Green", "#3fa06a", "#f8d8bc", "#8a3f7c", "#ffc93c"],
    ["Purple", "#8f5ac0", "#ffe6d6", "#2f7f8a", "#ffd76a"],
  ],
  butterfly: [
    ["Blue morpho", "#4aa8f0", "#8fd6ff", "#2c3560", "#ffe27a"],
    ["Monarch", "#ff9a3a", "#ffc66b", "#3a2a30", "#fff2d6"],
    ["Rose", "#ff8fb4", "#ffd0de", "#7a3560", "#fff0a8"],
    ["Lime", "#b4dc54", "#e6f5a4", "#46603a", "#ff9f6a"],
  ],
  fairy: [
    ["Bellflower", "#8f8cf0", "#ffdcc2", "#7a4a34", "#ffe27a"],
    ["Poppy", "#ff7a6a", "#f6cda8", "#3a2a30", "#ffd0ec"],
    ["Fern", "#7fc86a", "#e0ab80", "#c96a34", "#fff2a0"],
    ["Daisy", "#ffd95a", "#b67c56", "#2f2630", "#ffffff"],
  ],
  ufo: [
    ["Chrome", "#c9d2e0", "#eef2f8", "#7c879c", "#ff6f7d"],
    ["Mint", "#9fe0c8", "#e6fbf2", "#4c9a86", "#ff9a5a"],
    ["Purple", "#a488e0", "#e4d8fb", "#5f489c", "#8cff9a"],
    ["Copper", "#dc9a6a", "#ffe2c4", "#8f5634", "#6fd6f0"],
  ],
  fireflies: [
    ["Amber", "#5a4a3e", "#f0d9a8", "#3a2e28", "#ffdf4a"],
    ["Green", "#46564a", "#d6ecb4", "#2c382e", "#b8f25a"],
    ["Blue", "#465070", "#c4d8f6", "#2a3048", "#6fd0ff"],
    ["Pink", "#5c4658", "#f6cfe0", "#3a2a38", "#ff9ad0"],
  ],
  ladybug: [
    ["Red", "#e8413a", "#ffffff", "#2f2a33", "#ff9d8a"],
    ["Orange", "#ff9a2e", "#ffffff", "#3a2c30", "#ffd08a"],
    ["Yellow", "#ffd23f", "#ffffff", "#2f2a33", "#fff0a4"],
    ["Blue", "#4a90e0", "#ffffff", "#262c44", "#a4d0ff"],
  ],
  cloud: [
    ["Fair", "#ffffff", "#f4faff", "#b4c4dc", "#ffc93c"],
    ["Dawn", "#ffe3dc", "#fff6f0", "#d8a4b4", "#ffc93c"],
    ["Evening", "#d9ccf4", "#f4eefe", "#9c8ac8", "#ffc93c"],
    ["Storm", "#aeb8ca", "#dfe5ef", "#74819a", "#ffc93c"],
  ],
  astronaut: [
    ["White", "#f6f7fa", "#d8dee8", "#6d788c", "#ff8a3a"],
    ["Orange", "#ff9a4a", "#ffd9b4", "#7c4a34", "#f2f6fa"],
    ["Blue", "#7fb4ea", "#dcebfa", "#3c5f8e", "#ffd23f"],
    ["Mint", "#a4dcc4", "#e6f8f0", "#4c8a78", "#ff8fa0"],
  ],
  cow: [
    ["Black and white", "#fbf8f2", "#ffe0dc", "#33303a", "#e9b13c"],
    ["Brown and white", "#fbf4ea", "#ffe0dc", "#a8623a", "#e9b13c"],
    ["Bali", "#b8683a", "#fff4e2", "#5a3324", "#e9b13c"],
    ["Highland", "#d98a4a", "#ffe2bc", "#a85a28", "#c9ccd6"],
  ],
  goat: [
    ["White", "#f8f2e6", "#fffdf6", "#b9a88e", "#8f7a62"],
    ["Kacang", "#a86f44", "#f0d8b4", "#5a3a2a", "#6b5444"],
    ["Etawa", "#f6ecdc", "#fffaf0", "#7a4630", "#8a7460"],
    ["Black", "#45404c", "#8d8796", "#2a2630", "#a39a8c"],
  ],
  rooster: [
    ["Jungle fowl", "#c9542a", "#f0a23c", "#234a4a", "#ffc93c"],
    ["White", "#fbf7ec", "#ffffff", "#d6cbb6", "#f2b03a"],
    ["Cemani", "#3c3a4a", "#5a5870", "#23222e", "#6f6a80"],
    ["Golden", "#f2b04a", "#ffe0a0", "#7a3a24", "#f2a02e"],
  ],
  squirrel: [
    ["Red", "#d0703a", "#fff2de", "#8f4424", "#a8683a"],
    ["Gray", "#9aa0ac", "#f6f4f0", "#5f6674", "#a8683a"],
    ["Black", "#4a4450", "#a89a94", "#2c2833", "#b8804a"],
    ["Cream", "#f2d8ae", "#fffaf0", "#c79a62", "#a8683a"],
  ],
  buffalo: [
    ["Slate", "#767a88", "#aeb0ba", "#4c4f5c", "#d9d2c4"],
    ["Brown", "#7d6458", "#b89e90", "#503c34", "#e0d2bc"],
    ["Toraja", "#f0e6dc", "#fff6ee", "#4a4450", "#e6d8c0"],
    ["Clay", "#a87a64", "#d9b4a0", "#6e4838", "#eadcc6"],
  ],
  deer: [
    ["Rusa", "#c98450", "#fff0da", "#8a5230", "#d9b48a"],
    ["Fallow", "#b0764a", "#f8e6cc", "#6e4428", "#c9a57c"],
    ["White", "#f6eddc", "#ffffff", "#cdb898", "#cbb08a"],
    ["Dusk", "#8f6f66", "#ead8ca", "#5a4240", "#c4a48c"],
  ],
  wolf: [
    ["Gray", "#8b93a3", "#eef0f2", "#565d6e", "#ffcf57"],
    ["White", "#f3f1ec", "#ffffff", "#b9b6b2", "#ffcf57"],
    ["Black", "#46444f", "#8f8c98", "#2b2a33", "#ffd05a"],
    ["Timber", "#a58668", "#f4e8d6", "#614a3a", "#ffc24a"],
  ],
  // Steel, shirt or vest, deep steel, the screen's light.
  pipo: [
    ["Company navy", "#9aa0a8", "#22426f", "#5d636c", "#f2e34a"],
    ["Paradise red", "#9aa0a8", "#c8262e", "#5d636c", "#fff2a0"],
    ["Stainless", "#c3cad2", "#3a5f8f", "#7f8893", "#8ff0ff"],
    ["Black steel", "#565b64", "#1c2c48", "#30343b", "#ffc93c"],
  ],
  flo: [
    ["Hi-vis yellow", "#9aa0a8", "#e4ea35", "#5d636c", "#f2e34a"],
    ["Lime", "#9aa0a8", "#9fe04a", "#5d636c", "#f2e34a"],
    ["Stainless", "#c3cad2", "#e4ea35", "#7f8893", "#8ff0ff"],
    ["Black steel", "#565b64", "#d5dc3a", "#30343b", "#ff9a5a"],
  ],
  flavo: [
    ["Hi-vis orange", "#9aa0a8", "#ff8a1f", "#5d636c", "#f2e34a"],
    ["Red", "#9aa0a8", "#ee4a3a", "#5d636c", "#f2e34a"],
    ["Stainless", "#c3cad2", "#ff8a1f", "#7f8893", "#8ff0ff"],
    ["Black steel", "#565b64", "#f27a1a", "#30343b", "#9bf27a"],
  ],
  alpaca: [
    ["Cream", "#fbf1df", "#fffaf0", "#d9bf9c", "#6a4a3c"],
    ["Fawn", "#dca873", "#fbe6cb", "#ad7443", "#5a3a2c"],
    ["Chocolate", "#7b513f", "#b88a70", "#52342a", "#2f2226"],
    ["Rose gray", "#b9a7a9", "#f6eeec", "#877478", "#4a3a42"],
  ],
  quokka: [
    ["Brown", "#a97a52", "#f0d9b8", "#74502f", "#4a342a"],
    ["Honey", "#d9a566", "#fff0d2", "#a97540", "#5a4030"],
    ["Gray", "#a39a92", "#eee8e0", "#706860", "#443c3c"],
    ["Cocoa", "#6f4f42", "#c9a68c", "#4a332a", "#2f2226"],
  ],
  fennec: [
    ["Sand", "#f3d3a0", "#fffaf0", "#7a5238", "#f4a8b8"],
    ["Rust", "#e39a5c", "#fff0dc", "#5e3626", "#f4a8b8"],
    ["Snow", "#f7f2ea", "#ffffff", "#8d8390", "#f7b6c2"],
    ["Dusk", "#8d7a86", "#efe4e4", "#453a48", "#eaa0b2"],
  ],
  "seal-pup": [
    ["White coat", "#f4f5f9", "#ffffff", "#c2c9d8", "#6f7688"],
    ["Silver", "#a9b3c3", "#e6ebf2", "#77839a", "#5b667c"],
    ["Sand", "#e6d2b0", "#fff6e4", "#b99c72", "#8d7250"],
    ["Slate", "#5f6a7e", "#aab4c6", "#414a5c", "#2f3646"],
  ],
  "polar-bear": [
    ["Polar", "#f7f4ec", "#ffffff", "#cbc9cf", "#8fa3bd"],
    ["Sunlit", "#f8e6c2", "#fffaec", "#d3b685", "#a98a5c"],
    ["Ice blue", "#d3e6f6", "#f8fcff", "#9cbbd6", "#6f94b6"],
    ["Cocoa", "#8a6552", "#e6cdb8", "#5f4234", "#3f2c26"],
  ],
  pomeranian: [
    ["Orange", "#f0a052", "#ffeccf", "#c5702c", "#e8606f"],
    ["White", "#fcf8f0", "#ffffff", "#dacdbd", "#e8606f"],
    ["Black and tan", "#433c48", "#e2a566", "#2a2530", "#e8606f"],
    ["Chocolate", "#8d5f48", "#e9c6a4", "#5e3b2c", "#e8606f"],
  ],
  dachshund: [
    ["Black and tan", "#40373d", "#d9954f", "#2b2429", "#e8606f"],
    ["Red", "#bd6a36", "#e9ae74", "#87431f", "#e8606f"],
    ["Dapple", "#9d9aa8", "#ecc79a", "#54505f", "#e8606f"],
    ["Cream", "#f0d6a8", "#fff3da", "#c49b62", "#e8606f"],
  ],
  "lop-rabbit": [
    ["Fawn", "#e2b483", "#fff4e2", "#bd8450", "#f2a3b3"],
    ["Snow", "#fbf8f2", "#ffffff", "#ddd2c6", "#f2a3b3"],
    ["Blue gray", "#97a1b3", "#eef1f6", "#6b758a", "#f2a3b3"],
    ["Chestnut", "#98634a", "#f2d8bd", "#6b412e", "#f2a3b3"],
  ],
  chinchilla: [
    ["Silver", "#a6adbc", "#f7f7fa", "#6d7487", "#f2a3b3"],
    ["Beige", "#dfc8ae", "#fffaf2", "#ab8c70", "#f2a3b3"],
    ["Violet", "#a89ec0", "#f6f2fc", "#756a92", "#f2a3b3"],
    ["Ebony", "#4a4753", "#8c8798", "#302d38", "#e09aaa"],
  ],
  beaver: [
    ["Brown", "#9a6440", "#dfb58c", "#6b4129", "#5c4a48"],
    ["Golden", "#cf9850", "#f8dfb0", "#96652e", "#6b5548"],
    ["Dark", "#5f4740", "#a98a78", "#3f2e2a", "#3a3238"],
    ["Ash", "#9b938e", "#dfd9d2", "#6b645f", "#4d4850"],
  ],
  meerkat: [
    ["Tan", "#d9b080", "#fbeed6", "#5a4034", "#a97c50"],
    ["Sand", "#ecd3a4", "#fffaec", "#6e5238", "#c4a070"],
    ["Rust", "#c88254", "#fae0c4", "#4a2f28", "#955632"],
    ["Silver", "#b3aca8", "#f4f1ee", "#4c464a", "#857d7a"],
  ],
  platypus: [
    ["Brown", "#8a6046", "#dcb68e", "#5c3d2c", "#4f5a6a"],
    ["Teal", "#3f8f92", "#bfe6dc", "#28636a", "#f2a03e"],
    ["Slate", "#6c7285", "#c6cbd8", "#474c5e", "#39404f"],
    ["Honey", "#c98f56", "#fbe2bc", "#8f5f34", "#6a5a58"],
  ],
  puffin: [
    ["Atlantic", "#33343f", "#fbfaf6", "#22232c", "#ff7a2e"],
    ["Tufted", "#2f3038", "#50525e", "#1f2027", "#ff8a3a"],
    ["Brown", "#6d5044", "#fbf3e6", "#4a342c", "#ff8a3a"],
    ["Blue", "#44648c", "#f6fafd", "#2c4568", "#ff7f5a"],
  ],
  pangolin: [
    ["Bronze", "#b3804e", "#f1d6b4", "#7d5432", "#dcaa70"],
    ["Slate", "#7b8494", "#dcdde2", "#525a6a", "#a6afbe"],
    ["Copper", "#cb7246", "#f9d8bd", "#8f4529", "#f0a070"],
    ["Moss", "#829064", "#e8e4c4", "#586442", "#b0bd86"],
  ],
};

const COAT_AT: Partial<Record<LobbyPetCoat, 0 | 1 | 2 | 3>> = { natural: 0, second: 1, third: 2, fourth: 3 };

/** What a coat is called on this species. */
export function coatName(pet: Species, coat: LobbyPetCoat): string {
  const at = COAT_AT[coat];
  return at === undefined ? (coat === "candy" ? "Candyfloss" : "Galaxy") : COATS[pet][at][0];
}

const cache = new Map<string, Coat>();

/** The colours of `pet` in `coat`, with `tint` (a #rrggbb) dyeing the coat if set. Cached: a frame allocates nothing. */
export function coatOf(pet: Species, coat: LobbyPetCoat, tint: string | null): Coat {
  // Untinted natural coats are nearly every pet, so their key is the plain name.
  const key = tint === null && coat === "natural" ? pet : `${pet}|${coat}|${tint ?? ""}`;
  let out = cache.get(key);
  if (out) return out;
  const [, body, belly, dark, accent] = COATS[pet][COAT_AT[coat] ?? 0];
  out = { body, belly, dark, accent, stars: false };
  if (coat === "candy") out = { body: "#ffb7dc", belly: "#fff2fb", dark: "#a48cf0", accent: "#6fdfe6", stars: false };
  if (coat === "galaxy") out = { body: "#47379c", belly: "#9a7cf0", dark: "#251c5e", accent: "#ffd76a", stars: true };
  if (tint !== null) out = { ...out, body: tint, belly: lighten(tint, 0.66), dark: shade(tint, -0.24) };
  if (cache.size > 400) cache.clear();
  cache.set(key, out);
  return out;
}

/** The colours shown on a coat's chip in the customiser. */
export const coatSwatch = (pet: Species, coat: LobbyPetCoat): readonly [string, string, string] => {
  const c = coatOf(pet, coat, null);
  return [c.body, c.belly, c.dark];
};
