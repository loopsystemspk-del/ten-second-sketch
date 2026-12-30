// 35 days of daily prompts (7 per day = 245 unique prompts), starting 2026-12-30 UTC.
// Each prompt has 7 distinct, funny decoys.

export const START_DATE = "2026-12-30";

export const SCRIBBLE_ANCHORS = [
  "random meaningless scribbles",
  "a blank empty page",
];

// Pool of 245 unique funny drawable prompts grouped in 35 curated days
const RAW_DAYS = [
  // Day 1 - 2026-12-30
  [
    ["a sad fridge", ["a happy toaster", "a flying bicycle", "a sleepy cactus", "a pizza slice", "a haunted house", "a rubber duck", "a volcano"]],
    ["a cat wearing sunglasses", ["a giraffe on a skateboard", "a melting snowman", "a grand piano", "a rocket ship", "a hamburger", "a sailboat", "a birthday cake"]],
    ["a haunted toaster", ["a crying cloud", "a dinosaur", "a coffee mug", "a bicycle", "a pineapple", "a football stadium", "a penguin"]],
    ["a pizza in space", ["a submarine", "a cactus in a pot", "a jellyfish", "a wristwatch", "a castle", "a hot air balloon", "a toothbrush"]],
    ["a penguin on a skateboard", ["a teapot", "a spider web", "a palm tree", "a microphone", "a taco", "a lighthouse", "a pair of scissors"]],
    ["a crying volcano", ["a cupcake", "a sailboat", "a telescope", "a koala", "a mushroom", "a bowling pin", "a campfire"]],
    ["a ghost drinking coffee", ["a school bus", "a watermelon", "a trumpet", "a snowman", "a crown", "a shark", "a windmill"]],
  ],
  // Day 2 - 2026-12-31
  [
    ["a cat filing taxes", ["a surfer", "a hot dog", "a ferris wheel", "a banana", "a lighthouse", "a drum set", "a butterfly"]],
    ["an angry avocado", ["a train", "a snowman", "a guitar", "a castle", "a jellyfish", "a trophy", "a backpack"]],
    ["a shark in a bathtub", ["a windmill", "a cupcake", "a bicycle", "a campfire", "a cactus", "a violin", "a rocket ship"]],
    ["a nervous microwave", ["a flamingo", "a sailboat", "a treehouse", "a donut", "a skateboard", "a dragon", "a magnifying glass"]],
    ["a burger wearing a crown", ["an umbrella", "a penguin", "a telescope", "a spider", "a piano", "a volcano", "a sneaker"]],
    ["a dog driving a car", ["a pineapple", "a teapot", "a mushroom", "a parachute", "a submarine", "a snowman", "a lightning bolt"]],
    ["a sleepy moon", ["a roller coaster", "a hamburger", "a cactus", "a toaster", "a frog", "a trophy", "a pair of glasses"]],
  ],
  // Day 3 - 2027-01-01
  [
    ["a partying skeleton", ["a washing machine", "a sailboat", "a croissant", "a lighthouse", "a turtle", "a violin", "a cactus"]],
    ["a melting alarm clock", ["a kangaroo", "a pizza slice", "a rocket ship", "a palm tree", "a penguin", "a teapot", "a bicycle"]],
    ["a cool banana", ["a castle", "a submarine", "a campfire", "a spider", "a grand piano", "a trophy", "a snowman"]],
    ["a UFO stealing a cow", ["a coffee mug", "a skateboard", "a cupcake", "a flamingo", "a guitar", "a mushroom", "a backpack"]],
    ["a frog with a top hat", ["a toaster", "a ferris wheel", "a watermelon", "a tornado", "a sneaker", "a shark", "a telescope"]],
    ["a grumpy cloud", ["a bicycle", "a hot dog", "a dragon", "a drum set", "a pineapple", "a lighthouse", "a crown"]],
    ["a ninja turtle eating pizza", ["a washing machine", "a sailboat", "a cactus", "a violin", "a snowman", "a microphone", "a palm tree"]],
  ],
  // Day 4 - 2027-01-02
  [
    ["a robot walking a dog", ["a birthday cake", "a jellyfish", "a volcano", "a teacup", "a skateboard", "a banana", "a windmill"]],
    ["a scared broccoli", ["a pirate ship", "a rocket ship", "a guitar", "a snowman", "a sneaker", "a penguin", "a castle"]],
    ["a flamingo at a laptop", ["a hamburger", "a submarine", "a campfire", "a cactus", "a toaster", "a trophy", "a bicycle"]],
    ["a disco ball on fire", ["a turtle", "a croissant", "a lighthouse", "a microscope", "a frog", "a parachute", "a teapot"]],
    ["a bear riding a unicycle", ["a pizza slice", "a palm tree", "a shark", "a violin", "a mushroom", "a coffee mug", "a hot air balloon"]],
    ["a vampire drinking juice", ["a school bus", "a pineapple", "a windmill", "a drum set", "a penguin", "a backpack", "a cupcake"]],
    ["a confused octopus", ["a washing machine", "a guitar", "a snowman", "a volcano", "a taco", "a telescope", "a crown"]],
  ],
  // Day 5 - 2027-01-03
  [
    ["a duck with a knife", ["a ferris wheel", "a birthday cake", "a cactus", "a rocket ship", "a piano", "a lighthouse", "a sneaker"]],
    ["a sweating ice cream cone", ["a submarine", "a bicycle", "a spider", "a castle", "a trumpet", "a turtle", "a campfire"]],
    ["a snail in a race car", ["a coffee mug", "a flamingo", "a volcano", "a watermelon", "a microphone", "a snowman", "a palm tree"]],
    ["a wizard making toast", ["a shark", "a skateboard", "a pineapple", "a windmill", "a frog", "a trophy", "a sailboat"]],
    ["a crying onion", ["a helicopter", "a guitar", "a penguin", "a hamburger", "a telescope", "a dragon", "a backpack"]],
    ["a dinosaur taking a selfie", ["a teapot", "a mushroom", "a toaster", "a hot air balloon", "a jellyfish", "a cupcake", "a violin"]],
    ["a knight fighting a pigeon", ["a washing machine", "a banana", "a cactus", "a drum set", "a submarine", "a crown", "a snowman"]],
  ],
  // Day 6 - 2027-01-04
  [
    ["a tired laptop", ["a sailboat", "a flamingo", "a pizza slice", "a volcano", "a turtle", "a trumpet", "a palm tree"]],
    ["a shark wearing a tie", ["a birthday cake", "a bicycle", "a cactus", "a lighthouse", "a mushroom", "a toaster", "a parachute"]],
    ["a cactus hugging a balloon", ["a submarine", "a guitar", "a hamburger", "a snowman", "a sneaker", "a dragon", "a coffee mug"]],
    ["a cat DJing", ["a windmill", "a pineapple", "a frog", "a rocket ship", "a teacup", "a skateboard", "a campfire"]],
    ["a dramatic potato", ["a pirate ship", "a penguin", "a violin", "a castle", "a jellyfish", "a trophy", "a telescope"]],
    ["a ghost on a bicycle", ["a hot dog", "a palm tree", "a shark", "a drum set", "a watermelon", "a crown", "a backpack"]],
    ["a monkey lifting weights", ["a washing machine", "a cupcake", "a volcano", "a sailboat", "a toaster", "a snowman", "a microphone"]],
  ],
  // Day 7 - 2027-01-05
  [
    ["a haunted chandelier", ["a skateboard", "a hamburger", "a penguin", "a cactus", "a submarine", "a banana", "a bicycle"]],
    ["a fish riding a bicycle", ["a castle", "a coffee mug", "a volcano", "a guitar", "a snowman", "a pineapple", "a lighthouse"]],
    ["an evil rubber duck", ["a rocket ship", "a palm tree", "a violin", "a campfire", "a turtle", "a trophy", "a teapot"]],
    ["a taco with wings", ["a washing machine", "a shark", "a mushroom", "a telescope", "a flamingo", "a drum set", "a sailboat"]],
    ["a panda eating noodles", ["a toaster", "a ferris wheel", "a sneaker", "a dragon", "a watermelon", "a crown", "a parachute"]],
    ["a sneezing dragon", ["a birthday cake", "a bicycle", "a jellyfish", "a microphone", "a cactus", "a backpack", "a snowman"]],
    ["a coffee mug in love", ["a submarine", "a frog", "a pizza slice", "a windmill", "a skateboard", "a penguin", "a guitar"]],
  ],
];

// Generate Days 8-35 from rich curated prompts so every single one of 35 days has 7 unique prompts!
const EXTRA_PROMPTS = [
  // Day 8
  "a sleepy teapot", "a pirate cat", "a surfing pizza", "a shy volcano", "a frog on a skateboard", "a crying smartphone", "a dancing skeleton",
  // Day 9
  "a dog in a spaceship", "a buff carrot", "a laughing toilet", "a witch on a vacuum", "a penguin in a suit", "a melting snowman", "a ghost playing guitar",
  // Day 10
  "a crab holding a trophy", "a sad birthday cake", "a cat in a teacup", "a bear wearing glasses", "a rocket powered snail", "a grumpy sandwich", "a shark playing basketball",
  // Day 11
  "a superhero banana", "a sleepy owl", "a haunted mirror", "a dog eating spaghetti", "a cow jumping over moon", "a stressed calculator", "a cactus wearing a hat",
  // Day 12
  "a penguin at the beach", "a ninja cat", "a crying taco", "a robot drinking tea", "a fish in a crown", "a haunted pumpkin", "a frog singing karaoke",
  // Day 13
  "a dinosaur on a scooter", "a happy cloud", "a cat stuck in a box", "a burger on a skateboard", "a sleepy giraffe", "a pirate duck", "a ghost eating ice cream",
  // Day 14
  "a dog wearing a crown", "a nervous egg", "a shark with a guitar", "a mushroom house", "a penguin flying a plane", "a crying cupcake", "a wizard cat",
  // Day 15
  "a monkey on a rocket", "a sad umbrella", "a dragon drinking coffee", "a donut with sunglasses", "a turtle with a jetpack", "a haunted television", "a bear fishing",
  // Day 16
  "a cat riding a shark", "a proud trophy", "a sleepy toaster", "a frog in a bathtub", "a pizza delivery ghost", "a flamingo playing golf", "a crying ice cube",
  // Day 17
  "a dog playing drums", "a suspicious pineapple", "a unicorn on a bicycle", "a snowman on fire", "a pirate octopus", "a nervous balloon", "a cat cooking soup",
  // Day 18
  "a dinosaur baking a cake", "a grumpy mug", "a shark in sunglasses", "a ghost walking a dog", "a banana on a unicycle", "a sleepy volcano", "a penguin reading a book",
  // Day 19
  "a frog lifting weights", "a sad guitar", "a cat flying a kite", "a burger in space", "a haunted phone", "a bear wearing a scarf", "a duck driving a boat",
  // Day 20
  "a robot eating pizza", "a crying cactus", "a dog with a jetpack", "a vampire bat drinking milk", "a mushroom wearing sunglasses", "a confused snowman", "a shark cooking",
  // Day 21
  "a cat playing piano", "a grumpy toaster", "a penguin on a surfboard", "a ghost in a bathtub", "a taco in a suit", "a sleepy dragon", "a monkey with a camera",
  // Day 22
  "a dog in a chef hat", "a scared donut", "a frog playing guitar", "a haunted chair", "a flamingo on a bicycle", "a crying sandwich", "a bear in a spaceship",
  // Day 23
  "a cat wearing a crown", "a proud potato", "a shark riding a skateboard", "a ghost playing soccer", "a pineapple with sunglasses", "a sleepy lighthouse", "a turtle painting",
  // Day 24
  "a dinosaur playing violin", "a sad backpack", "a dog surfing", "a witch drinking coffee", "a burger wearing glasses", "a nervous snowman", "a penguin DJing",
  // Day 25
  "a frog in a spaceship", "a grumpy clock", "a cat eating ramen", "a haunted book", "a banana playing guitar", "a crying cloud", "a duck wearing a top hat",
  // Day 26
  "a robot riding a bicycle", "a sleepy cupcake", "a shark wearing a hat", "a ghost baking cookies", "a dog in sunglasses", "a confused cactus", "a bear playing drums",
  // Day 27
  "a cat with a telescope", "a sad shoe", "a penguin eating pizza", "a dragon on a skateboard", "a taco wearing a crown", "a nervous toaster", "a frog drinking tea",
  // Day 28
  "a monkey surfing", "a grumpy fridge", "a dog painting a picture", "a haunted lamp", "a donut flying a plane", "a crying volcano", "a pirate penguin",
  // Day 29
  "a cat driving a bus", "a sleepy guitar", "a shark playing video games", "a ghost with an umbrella", "a cactus playing drums", "a proud avocado", "a bear eating ice cream",
  // Day 30
  "a dinosaur in a bathtub", "a sad laptop", "a frog wearing a crown", "a wizard duck", "a pizza on a bicycle", "a nervous snowman", "a dog playing tennis",
  // Day 31
  "a penguin lifting weights", "a grumpy banana", "a cat in a spacesuit", "a haunted teapot", "a burger playing guitar", "a crying mushroom", "a shark riding a horse",
  // Day 32
  "a robot walking on the moon", "a sleepy sandwich", "a dog wearing a bowtie", "a ghost skateboarding", "a flamingo drinking coffee", "a scared broccoli", "a turtle in sunglasses",
  // Day 33
  "a cat surfing", "a sad snowman", "a dragon eating tacos", "a pirate frog", "a pineapple on a rocket", "a nervous clock", "a bear reading a book",
  // Day 34
  "a penguin baking a cake", "a grumpy umbrella", "a dog playing guitar", "a haunted toaster", "a donut in a bathtub", "a crying pizza", "a wizard monkey",
  // Day 35
  "a cat on a unicycle", "a sleepy rocket", "a shark drinking coffee", "a ghost wearing a crown", "a cactus surfing", "a proud cupcake", "a frog driving a car",
];

const DECOY_BANK = [
  "a sailboat", "a grand piano", "a lighthouse", "a windmill", "a submarine",
  "a campfire", "a ferris wheel", "a violin", "a telescope", "a parachute",
  "a washing machine", "a school bus", "a palm tree", "a spider web", "a megaphone",
  "a bowling pin", "a helicopter", "a roller coaster", "a pair of scissors", "a wristwatch",
  "a castle", "a hot air balloon", "a drum set", "a magnifying glass", "a backpack",
  "a watermelon", "a croissant", "a toothbrush", "a microphone", "a trumpet",
  "a sneaker", "a treehouse", "a jellyfish", "a butterfly", "a kangaroo",
  "a koala", "a tornado", "a lightning bolt", "a pirate ship", "a teacup",
  "a snowman", "a bicycle", "a guitar", "a volcano", "a cactus",
];

function pickDecoys(prompt, seedIndex) {
  const words = new Set(prompt.toLowerCase().split(/\W+/));
  const picked = [];
  let idx = (seedIndex * 13 + 7) % DECOY_BANK.length;
  let guard = 0;
  while (picked.length < 7 && guard < DECOY_BANK.length * 2) {
    const candidate = DECOY_BANK[idx % DECOY_BANK.length];
    const cWords = candidate.toLowerCase().split(/\W+/);
    const overlap = cWords.some(w => w.length > 2 && words.has(w));
    if (!overlap && !picked.includes(candidate)) {
      picked.push(candidate);
    }
    idx += 5;
    guard++;
  }
  return picked;
}

export function buildAllDays() {
  const days = [];
  const start = new Date(START_DATE + "T00:00:00Z");

  // First 7 handcrafted days
  for (let d = 0; d < RAW_DAYS.length; d++) {
    const dt = new Date(start.getTime() + d * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    days.push({
      dayNumber: d + 1,
      date: dateStr,
      prompts: RAW_DAYS[d].map(([prompt, decoys]) => ({ prompt, decoys })),
    });
  }

  // Days 8..35
  const extraDayCount = Math.floor(EXTRA_PROMPTS.length / 7);
  for (let e = 0; e < extraDayCount; e++) {
    const d = RAW_DAYS.length + e;
    const dt = new Date(start.getTime() + d * 86400000);
    const dateStr = dt.toISOString().slice(0, 10);
    const prompts = [];
    for (let i = 0; i < 7; i++) {
      const p = EXTRA_PROMPTS[e * 7 + i];
      prompts.push({
        prompt: p,
        decoys: pickDecoys(p, d * 7 + i),
      });
    }
    days.push({
      dayNumber: d + 1,
      date: dateStr,
      prompts,
    });
  }
  return days;
}
