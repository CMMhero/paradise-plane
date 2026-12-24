// Paradise TCG, Series 4 "Gadgets, Tools & Wheels". Same generator shape as Series 2, so a card's id and number
// never change once shipped: never reorder or delete rows, new cards go into a later series.
// Only types come from ./cards.ts (erased at runtime), so there is no import cycle.
import type { CardDef, CardMove, Rarity } from "./cards.ts";

/** The Series 4 collections, in book order. Ids are part of the stored data once shipped. */
export const SERIES_4_COLLECTIONS = [
  { id: "gadgets", name: "Gadgets & Power" },
  { id: "handtools", name: "Hand & Power Tools" },
  { id: "vehicles", name: "Vehicles" },
  { id: "facility", name: "Site & Facility" },
] as const;
type Col = (typeof SERIES_4_COLLECTIONS)[number]["id"];

type MoveSrc = readonly [icon: string, name: string, text: string, base: number];
/** [art look, card name, stat value, grade badge, rarity, flavor]. */
type Row = readonly [look: string, name: string, stat: string, grade: string, rarity: Rarity, flavor: string];
type Fam = {
  col: Col;
  model: string;
  type: string;
  label: string;
  moves: readonly [MoveSrc, MoveSrc];
  rows: readonly Row[];
};

// Move values grow with rarity, same ladder as Series 1 and 2: 30 / 60 / 75 / 105 / 180 / 300 for a base of 30.
const VALUE_MULT: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 2.5,
  epic: 3.5,
  legendary: 6,
  mythic: 10,
  exotic: 16,
  class2500: 25,
};

const FAMILIES: readonly Fam[] = [
  // ---- Gadgets & Power ----
  {
    col: "gadgets",
    model: "s4-watch",
    type: "Gadgets & Power · Wearable · heart rate · steps",
    label: "CASE",
    moves: [
      ["◎", "Stand Up", "Buzzes in the middle of the meeting", 30],
      ["▲", "Step Count", "Walks to the printer and calls it cardio", 15],
    ],
    rows: [
      ["sport", "Smart Watch Sport", "44mm", "ALUMINIUM", "common", "Congratulates you for walking to the pantry."],
      ["round", "Smart Watch Classic", "46mm", "STEEL", "uncommon", "Looks like a watch. Behaves like a manager."],
      ["rugged", "Smart Watch Rugged", "49mm", "TITANIUM", "rare", "Good to 100 metres deep. Mostly sees rain."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-tablet",
    type: "Gadgets & Power · Tablet · touch screen · Wi-Fi",
    label: "SCREEN",
    moves: [
      ["◎", "Swipe", "Finds the drawing on the ninth try", 30],
      ["■", "Rotate Lock", "Turns the page exactly when you do not", 15],
    ],
    rows: [
      ["basic", "Tablet Everyday", "10.9in", "LCD", "common", "Bought for work. Mostly plays cartoons on Sunday."],
      ["pen", "Tablet Pro with Pen", "11in", "OLED", "uncommon", "Signs drawings, circles valves, asks why."],
      ["rugged", "Tablet Rugged Yard", "10in", "IP68", "rare", "Dropped off a flange stack. The flange apologised."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-phone",
    type: "Gadgets & Power · Smartphone · 5G · dual SIM",
    label: "SCREEN",
    moves: [
      ["◎", "Send Location", "Says five minutes away. Is still in the shower", 30],
      ["▲", "Mute Group", "Silences 99 messages until next year", 15],
    ],
    rows: [
      ["black", "Smartphone Midnight", "6.3in", "GLASS", "common", "Three cameras, all used to photograph receipts."],
      [
        "cracked",
        "Smartphone Cracked",
        "6.1in",
        "GLASS, WAS",
        "common",
        "Still works. Just swipe around the sharp part.",
      ],
      [
        "blue",
        "Smartphone Sky Blue",
        "6.3in",
        "ALUMINIUM",
        "uncommon",
        "The case costs less than the regret of no case.",
      ],
      ["ti", "Smartphone Titanium", "6.9in", "TITANIUM", "rare", "Aerospace metal, used to order fried rice."],
      [
        "gold",
        "The Boss's Other Phone",
        "6.9in",
        "24K PLATED",
        "legendary",
        "It rings once a year. Everyone stands up.",
      ],
    ],
  },
  {
    col: "gadgets",
    model: "s4-fold",
    type: "Gadgets & Power · Foldable phone · flexible OLED",
    label: "OPEN",
    moves: [
      ["■", "Snap Shut", "Ends the call the way calls should end", 30],
      ["◎", "Unfold", "Makes the same email twice as big", 15],
    ],
    rows: [
      ["flip", "Flip Phone Reborn", "6.7in", "FLEX OLED", "rare", "Everything your 2006 phone did, plus invoices."],
      [
        "book",
        "Foldable Phone Duo",
        "8.0in",
        "FLEX OLED",
        "epic",
        "Do not press the crease. Everyone presses the crease.",
      ],
    ],
  },
  {
    col: "gadgets",
    model: "s4-buds",
    type: "Gadgets & Power · Earbuds · charging case",
    label: "PLAY",
    moves: [
      ["◎", "In Ear", "Nods along, hears nothing", 30],
      ["▲", "Lost Left", "One of them is always under the seat", 15],
    ],
    rows: [
      ["white", "Earbuds Case White", "24h", "ABS", "common", "Everyone owns this one. Check the name sticker."],
      ["night", "Earbuds Case Night Blue", "30h", "ANC", "uncommon", "Turns the open office into a quiet beach."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-powerbank",
    type: "Gadgets & Power · Power bank · USB-C PD",
    label: "CAP",
    moves: [
      ["■", "Lend", "Leaves the desk full, comes back empty", 30],
      ["▲", "Fast Charge", "Forty percent before the lift arrives", 15],
    ],
    rows: [
      ["slim", "Power Bank Slim", "10Ah", "ALUMINIUM", "common", "Fully charged only on days you do not need it."],
      ["display", "Power Bank Display", "20Ah", "100W PD", "uncommon", "Shows the exact percent of your confidence."],
      ["magnet", "Power Bank Magnetic", "5Ah", "MAGNET", "rare", "Clicks on. Falls off in the taxi. Clicks on."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-adaptor",
    type: "Gadgets & Power · AC adaptor · 100 to 240 V",
    label: "OUT",
    moves: [
      ["◎", "Plug In", "Wakes the laptop one minute before the demo", 30],
      ["■", "Warm Brick", "Keeps the ankles at 41 degrees", 15],
    ],
    rows: [
      ["cube", "USB-C Wall Charger", "20W", "POLYCARBONATE", "common", "Not included in the box. Nothing is."],
      ["brick", "Laptop AC Adaptor", "90W", "19.5V", "common", "Weighs more than the laptop. Tripped more people too."],
      ["gan", "GaN Charger 3-Port", "65W", "GaN", "uncommon", "Small, hot and always borrowed by someone from sales."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-cable",
    type: "Gadgets & Power · USB-C cable · charge and data",
    label: "LENGTH",
    moves: [
      ["◎", "Click In", "Fits first time. Finally, a plug with manners", 30],
      ["▲", "Tangle", "Ties itself to the headphones overnight", 15],
    ],
    rows: [
      ["white", "USB-C Cable White", "1m", "60W", "common", "Works if you hold it at this angle. No, this angle."],
      ["braid", "USB-C Cable Braided", "2m", "NYLON BRAID", "uncommon", "Survived 10,000 bends and one office chair."],
      ["good", "The Good Cable", "Yes", "240W", "mythic", "Charges, sends data, drives a screen. Never lend it."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-wireless",
    type: "Gadgets & Power · Wireless charger · Qi",
    label: "OUT",
    moves: [
      ["■", "Drop and Charge", "Two millimetres off centre, zero percent by dawn", 30],
      ["◎", "Bedside", "Glows gently at everything you forgot", 15],
    ],
    rows: [
      ["pad", "Wireless Charging Pad", "15W", "ALUMINIUM", "uncommon", "Wireless, except for the wire."],
      ["stand", "3-in-1 Charging Stand", "25W", "ALUMINIUM", "rare", "Phone, watch, earbuds. The family portrait."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-powerstrip",
    type: "Gadgets & Power · Extension lead · earthed sockets",
    label: "OUTLETS",
    moves: [
      ["■", "Share", "Feeds the whole meeting from one wall", 30],
      ["▲", "Red Switch", "Found by a foot, once a week", 15],
    ],
    rows: [
      ["white", "Power Strip 4-Way", "4", "16A", "common", "Holds four plugs, or two big ones and a grudge."],
      ["usb", "Power Strip USB", "3+3", "16A + USB", "uncommon", "First to be claimed at every airport gate."],
    ],
  },
  {
    col: "gadgets",
    model: "s4-powerstation",
    type: "Gadgets & Power · Portable power station · LFP cells",
    label: "CAP",
    moves: [
      ["■", "Blackout", "Keeps the coffee machine alive", 30],
      ["◎", "Site Power", "Runs the welder's radio all afternoon", 15],
    ],
    rows: [
      [
        "one",
        "Portable Power Station",
        "1kWh",
        "LFP",
        "epic",
        "When the grid gives up, this one makes instant noodles.",
      ],
    ],
  },
  {
    col: "gadgets",
    model: "s4-drone",
    type: "Gadgets & Power · Camera drone · 3-axis gimbal",
    label: "FLIGHT",
    moves: [
      ["◎", "Roof Check", "Finds the leak and eleven lost footballs", 30],
      ["▲", "Return Home", "Comes back by itself, unlike the ladder", 15],
    ],
    rows: [
      [
        "one",
        "The Drone Nobody May Fly",
        "34min",
        "4K",
        "legendary",
        "Four forms, three signatures, one gust of wind.",
      ],
    ],
  },

  // ---- Hand & Power Tools ----
  {
    col: "handtools",
    model: "s4-driver",
    type: "Hand & Power Tools · Screwdriver · soft grip",
    label: "TIP",
    moves: [
      ["◎", "Quarter Turn", "Tight, then a little more, then sorry", 30],
      ["▲", "Paint Tin", "Opens the lid it was never meant for", 15],
    ],
    rows: [
      ["slotted", "Slotted Driver 6 mm", "SL6", "S2 STEEL", "common", "Also a chisel, a lever and a very bad spoon."],
      ["phillips", "Phillips Driver PH2", "PH2", "S2 STEEL", "common", "Fits nine screws in ten. You have the tenth."],
      [
        "vde",
        "Insulated Driver 1000 V",
        "PZ2",
        "VDE 1000V",
        "uncommon",
        "Safe to one thousand volts. Please do not check.",
      ],
    ],
  },
  {
    col: "handtools",
    model: "s4-edriver",
    type: "Hand & Power Tools · Electric screwdriver · USB-C",
    label: "TORQUE",
    moves: [
      ["◎", "Bzzt", "One screw, zero wrist", 30],
      ["▲", "Strip Head", "Turns a cross into a perfect circle", 15],
    ],
    rows: [
      [
        "pistol",
        "Electric Screwdriver 12 V",
        "30Nm",
        "12V",
        "uncommon",
        "Built one shelf. Talks about it like a house.",
      ],
      ["pen", "Electric Screwdriver Pen", "3Nm", "ALUMINIUM", "rare", "For very small screws and very large feelings."],
    ],
  },
  {
    col: "handtools",
    model: "s4-impact",
    type: "Hand & Power Tools · Impact driver · brushless",
    label: "TORQUE",
    moves: [
      ["▲", "Hammer Blows", "Loosens the bolt and the neighbour's nerves", 30],
      ["■", "Hold On", "The tool stays still. You rotate", 15],
    ],
    rows: [
      ["driver", "Impact Driver 18 V", "205Nm", "18V", "rare", "Louder than the argument about who had it last."],
      ["inch", "Impact Wrench 1 Inch", "2000Nm", "36V", "epic", "Undoes flange bolts, wheel nuts and shoulders."],
    ],
  },
  {
    col: "handtools",
    model: "s4-precision",
    type: "Hand & Power Tools · Precision bits · 4 mm",
    label: "BITS",
    moves: [
      ["◎", "Tiny Turn", "Opens the laptop. Closing it is another card", 30],
      ["■", "Spare Screw", "Everything works. One screw is left over", 15],
    ],
    rows: [
      [
        "set",
        "Precision Driver Set",
        "36pc",
        "S2 STEEL",
        "uncommon",
        "Thirty-six bits. The one you need is under the sofa.",
      ],
    ],
  },
  {
    col: "handtools",
    model: "s4-combo",
    type: "Hand & Power Tools · Combination wrench · ring and jaw",
    label: "SIZE",
    moves: [
      ["■", "Snug", "Flat on flat, no drama", 30],
      ["◎", "Flip Side", "Two more degrees in a very small gap", 15],
    ],
    rows: [
      [
        "single",
        "Combination Wrench 13",
        "13mm",
        "CR-V",
        "common",
        "Opens on one end, closes on the other. Like meetings.",
      ],
      ["set", "Combination Wrench Set", "8pc", "CR-V", "uncommon", "Eight on Monday. Seven by Wednesday."],
      [
        "ratcheting",
        "Ratcheting Wrench 17",
        "17mm",
        "72 TEETH",
        "rare",
        "Click click click. The sound of not lifting the tool.",
      ],
    ],
  },
  {
    col: "handtools",
    model: "s4-sockets",
    type: "Hand & Power Tools · Sockets · 1/2 inch drive",
    label: "DRIVE",
    moves: [
      ["■", "Click Round", "Seventy-two teeth, no wasted swing", 30],
      ["◎", "Roll Away", "Finds the only drain in the yard", 15],
    ],
    rows: [
      ["ratchet", "Ratchet Handle 1/2 Inch", "1/2in", "CR-V", "common", "The best fidget toy in the workshop."],
      ["set", "Socket Set 46 Piece", "46pc", "CR-V", "uncommon", "Forty-five included. You know which one is not."],
      [
        "ten",
        "The Missing 10 mm Socket",
        "10mm",
        "PRESUMED LOST",
        "mythic",
        "Last seen rolling under a truck in 2019.",
      ],
    ],
  },
  {
    col: "handtools",
    model: "s4-pipewrench",
    type: "Hand & Power Tools · Pipe wrench · hook jaw",
    label: "LENGTH",
    moves: [
      ["■", "Bite", "The harder you pull, the less it lets go", 30],
      ["▲", "Long Lever", "Give me a place to stand and a permit", 15],
    ],
    rows: [
      ["red", "Pipe Wrench 14 Inch", "350mm", "CAST IRON", "common", "Leaves a signature on everything it touches."],
      ["alu", "Pipe Wrench 36 Inch", "900mm", "ALUMINIUM", "uncommon", "The light one. It still needs its own chair."],
    ],
  },
  {
    col: "handtools",
    model: "s4-torque",
    type: "Hand & Power Tools · Torque wrench · 40 to 200 Nm",
    label: "SET",
    moves: [
      ["◎", "Click", "Says enough. You wanted one more", 30],
      ["■", "Star Pattern", "Opposite bolts, equal love", 15],
    ],
    rows: [
      ["click", "Torque Wrench Click", "120Nm", "±4%", "rare", "The only colleague who says stop at the right time."],
      ["digital", "Torque Wrench Digital", "120.4Nm", "±1%", "epic", "Remembers every bolt you skipped."],
      [
        "gold",
        "The Calibrated One",
        "121Nm",
        "GILDED",
        "legendary",
        "Its certificate is in date. Nobody has seen that before.",
      ],
    ],
  },
  {
    col: "handtools",
    model: "s4-grips",
    type: "Hand & Power Tools · Pliers · dipped handles",
    label: "LENGTH",
    moves: [
      ["■", "Grab", "Holds what fingers should not", 30],
      ["▲", "Pinch", "Palm, meet handle. Handle, meet palm", 15],
    ],
    rows: [
      ["pump", "Water Pump Pliers", "250mm", "CR-V", "common", "Seven jaw positions. Six of them wrong."],
      ["cutters", "Side Cutters", "180mm", "HRC 62", "common", "Snips cable ties and, once, the live one."],
      ["locking", "Locking Pliers", "10in", "CR-MO", "uncommon", "Clamped on in March. Now part of the machine."],
    ],
  },
  {
    col: "handtools",
    model: "s4-hammers",
    type: "Hand & Power Tools · Striking tool · forged head",
    label: "HEAD",
    moves: [
      ["▲", "Persuade", "The part now fits, legally speaking", 30],
      ["■", "Mind the Thumb", "Teaches one lesson, one time", 15],
    ],
    rows: [
      ["ballpeen", "Ball Peen Hammer", "500g", "FORGED", "common", "Flat side for nails. Round side for questions."],
      ["sledge", "Sledgehammer", "4kg", "FORGED", "common", "Step one of the plan and usually the last."],
    ],
  },
  {
    col: "handtools",
    model: "s4-grinder",
    type: "Hand & Power Tools · Angle grinder · 115 mm disc",
    label: "SPEED",
    moves: [
      ["▲", "Spark Shower", "Free fireworks, paperwork extra", 30],
      ["■", "Bevel", "Thirty-seven and a half degrees by eye", 15],
    ],
    rows: [
      ["corded", "Angle Grinder Corded", "11krpm", "850W", "common", "Glasses on. Then the other glasses on top."],
      ["cordless", "Angle Grinder Cordless", "9krpm", "18V", "rare", "Cuts anywhere, including where it was put down."],
    ],
  },
  {
    col: "handtools",
    model: "s4-measure",
    type: "Hand & Power Tools · Measuring · class II",
    label: "RANGE",
    moves: [
      ["◎", "Measure Twice", "Two readings, three opinions", 30],
      ["■", "Snap Back", "Returns home at the speed of regret", 15],
    ],
    rows: [
      [
        "tape",
        "Tape Measure Pro 8 m",
        "8m",
        "CLASS II",
        "common",
        "Can reach across the room. Folds halfway for laughs.",
      ],
      [
        "laser",
        "Laser Distance Meter",
        "50m",
        "±1.5mm",
        "uncommon",
        "Measures the office. The office is smaller than it was.",
      ],
    ],
  },
  {
    col: "handtools",
    model: "s4-storage",
    type: "Hand & Power Tools · Tool storage · steel",
    label: "SPACE",
    moves: [
      ["■", "Everything Has a Place", "The place is empty. The label is lovely", 30],
      ["◎", "Bottom Drawer", "Eleven allen keys and a fork", 15],
    ],
    rows: [
      [
        "cantilever",
        "Cantilever Tool Box",
        "5 trays",
        "STEEL",
        "uncommon",
        "Unfolds like a flower that smells of grease.",
      ],
      ["cabinet", "Rolling Tool Cabinet", "7 drawers", "STEEL", "epic", "Costs more than the van it replaced."],
    ],
  },

  // ---- Vehicles ----
  {
    col: "vehicles",
    model: "s4-scooter",
    type: "Vehicles · Scooter · automatic · two seats",
    label: "ENGINE",
    moves: [
      ["▲", "Filter", "Reaches the front of every red light", 30],
      ["◎", "Under Seat", "Raincoat, helmet, lunch, half a pipe fitting", 15],
    ],
    rows: [
      ["red", "Scooter Matic Red", "125cc", "PETROL", "common", "Left indicator on since the fuel station."],
      ["grey", "Scooter Matic Grey", "150cc", "PETROL", "common", "Parked with six hundred others just like it."],
      ["electric", "Electric Scooter Retro", "3kW", "ELECTRIC", "uncommon", "So quiet the security guard waves twice."],
    ],
  },
  {
    col: "vehicles",
    model: "s4-motorcycle",
    type: "Vehicles · Motorcycle · parallel twin",
    label: "ENGINE",
    moves: [
      ["▲", "Twist", "Nought to late in four seconds", 30],
      ["◎", "Lean", "Two wheels, one opinion about corners", 15],
    ],
    rows: [
      ["naked", "Motorcycle Street 250", "250cc", "TWIN", "uncommon", "Sounds fast at any speed, including parked."],
      ["cafe", "Motorcycle Café Racer", "650cc", "TWIN", "rare", "Built for coffee. Cannot carry coffee."],
    ],
  },
  {
    col: "vehicles",
    model: "s4-ebike",
    type: "Vehicles · E-bike · mid-drive motor",
    label: "RANGE",
    moves: [
      ["◎", "Assist", "Your legs, but with a bonus", 30],
      ["■", "Flat Battery", "Now it is just a heavy bicycle", 15],
    ],
    rows: [
      ["city", "E-Bike City", "80km", "250W", "uncommon", "Arrives dry, smug and four minutes early."],
      ["trail", "E-Bike Trail", "60km", "500Wh", "rare", "Uphill is optional now. Mud is not."],
    ],
  },
  {
    col: "vehicles",
    model: "s4-kick",
    type: "Vehicles · Kick scooter · folding · electric",
    label: "TOP",
    moves: [
      ["▲", "Last Mile", "Covers it. The first nine are your problem", 30],
      ["■", "Fold", "Fits under the desk, barks shins", 15],
    ],
    rows: [["black", "Electric Kick Scooter", "25km/h", "350W", "common", "Crosses the warehouse with great dignity."]],
  },
  {
    col: "vehicles",
    model: "s4-car",
    type: "Vehicles · Passenger car · five seats",
    label: "POWER",
    moves: [
      ["▲", "Toll Road", "Smooth all the way to the queue", 30],
      ["◎", "Reverse Beep", "Speeds up as the wall gets closer", 15],
    ],
    rows: [
      ["taxi", "Airport Taxi", "107hp", "METERED", "common", "Knows a shortcut. The shortcut has traffic too."],
      [
        "silver",
        "Sedan Silver",
        "150hp",
        "PETROL",
        "common",
        "The answer to which car is yours: that one, no, that one.",
      ],
      [
        "white",
        "Electric Car",
        "204hp",
        "ELECTRIC",
        "uncommon",
        "No engine noise. Now you can hear the dashboard squeak.",
      ],
      ["black", "Executive Sedan", "255hp", "HYBRID", "rare", "The back seat is where the decisions are made."],
      ["red", "Electric Car GT", "480hp", "DUAL MOTOR", "epic", "Nought to a hundred in the time it takes to brake."],
      ["champagne", "The Director's EV", "480hp", "CHAMPAGNE", "legendary", "Always charged. Always in the good spot."],
    ],
  },
  {
    col: "vehicles",
    model: "s4-pickup",
    type: "Vehicles · Pickup · single cab · 4x4",
    label: "LOAD",
    moves: [
      ["■", "Haul", "Carries pipe, tools and four opinions", 30],
      ["▲", "Low Range", "Mud is just road that has not decided yet", 15],
    ],
    rows: [["white", "Site Pickup", "1t", "4X4", "uncommon", "White, officially. Nobody has proof."]],
  },
  {
    col: "vehicles",
    model: "s4-boxtruck",
    type: "Vehicles · Box truck · six wheels",
    label: "LOAD",
    moves: [
      ["■", "Deliver", "Between eight and whenever", 30],
      ["◎", "Double Park", "Hazard lights make anything legal", 15],
    ],
    rows: [["white", "Box Truck", "4t", "DIESEL", "common", "Five more minutes, it says. It has said so all day."]],
  },
  {
    col: "vehicles",
    model: "s4-forklift",
    type: "Vehicles · Counterbalance forklift · side shift",
    label: "LIFT",
    moves: [
      ["■", "Raise", "Everything looks lighter from down here", 30],
      ["▲", "Beep Beep", "Clears the aisle, including the manager", 15],
    ],
    rows: [
      [
        "electric",
        "Electric Forklift 2.5 t",
        "2.5t",
        "LITHIUM",
        "rare",
        "Silent, except for everyone shouting watch out.",
      ],
      ["diesel", "Diesel Forklift 5 t", "5t", "DIESEL", "epic", "Moves the bundle, the rack and the schedule."],
    ],
  },
  {
    col: "vehicles",
    model: "s4-reach",
    type: "Vehicles · Reach truck · moving mast",
    label: "HEIGHT",
    moves: [
      ["■", "Reach", "Gets the pallet nobody remembers storing", 30],
      ["◎", "Tight Turn", "Spins in an aisle built for shopping carts", 15],
    ],
    rows: [
      [
        "aisle",
        "Narrow Aisle Reach Truck",
        "8.4m",
        "1.6T",
        "rare",
        "Drives sideways and still has better posture than you.",
      ],
    ],
  },
  {
    col: "vehicles",
    model: "s4-charger",
    type: "Vehicles · EV charger · Type 2 and CCS2",
    label: "OUT",
    moves: [
      ["◎", "Top Up", "Eighty percent and a long walk back", 30],
      ["■", "Occupied", "The car in it is full. The owner is at lunch", 15],
    ],
    rows: [
      ["wall", "EV Charger Wallbox", "7.4kW", "AC", "uncommon", "Overnight parking with extra steps."],
      ["fast", "EV Fast Charger", "150kW", "DC", "rare", "Eleven minutes. Exactly one coffee, no biscuit."],
    ],
  },
  {
    col: "vehicles",
    model: "s4-parking",
    type: "Vehicles · Parking bay · near the door · shaded",
    label: "BAYS",
    moves: [
      ["◎", "Appear", "Open for nine seconds a year", 30],
      ["▲", "Two Cars, One Gap", "Eye contact decides it", 15],
    ],
    rows: [
      [
        "free",
        "The Free Parking Spot",
        "1",
        "UNOCCUPIED",
        "mythic",
        "Next to the door, in the shade. Nobody will believe you.",
      ],
    ],
  },

  // ---- Site & Facility ----
  {
    col: "facility",
    model: "s4-gallon",
    type: "Site & Facility · Drinking water · 19 L refill",
    label: "VOLUME",
    moves: [
      ["■", "Lift with Legs", "Said by everyone, done by nobody", 30],
      ["◎", "Glug Glug", "Interrupts the call at the worst moment", 15],
    ],
    rows: [
      [
        "full",
        "Water Gallon Full",
        "19L",
        "POLYCARBONATE",
        "common",
        "Nineteen kilos. The whole room suddenly gets busy.",
      ],
      [
        "empty",
        "Water Gallon Empty",
        "0L",
        "POLYCARBONATE",
        "common",
        "Empty since Tuesday. Everyone saw. Nobody said.",
      ],
      ["stack", "Water Gallon Rack", "9 slots", "STEEL RACK", "uncommon", "Eight full of hope, one full of air."],
      ["dispenser", "Water Dispenser", "Hot/Cold", "TOP LOAD", "uncommon", "Where news arrives before the email does."],
      [
        "changed",
        "Somebody Changed the Gallon",
        "19L",
        "IRIDESCENT",
        "mythic",
        "Nobody asked. Nobody saw. A statue is planned.",
      ],
    ],
  },
  {
    col: "facility",
    model: "s4-crane",
    type: "Site & Facility · Lifting equipment · certified",
    label: "SWL",
    moves: [
      ["▲", "Up a Bit", "A bit more. A bit more. Too much", 30],
      ["■", "Tag Line", "Two people steer one very calm beam", 15],
    ],
    rows: [
      ["hoist", "Electric Chain Hoist", "1t", "GRADE 80", "common", "Four buttons. Two of them do the same thing."],
      ["jib", "Jib Crane", "500kg", "COLUMN", "uncommon", "One arm, always out, always helpful."],
      [
        "bridge",
        "Overhead Bridge Crane",
        "10t",
        "DOUBLE GIRDER",
        "rare",
        "Crosses the whole shed without touching the floor once.",
      ],
      ["mobile", "Mobile Crane", "60t", "4-SECTION", "epic", "Booked for an hour. Waited three for the wind."],
      ["tower", "Tower Crane", "8t", "LATTICE", "legendary", "Best view in the project and no way to get lunch."],
    ],
  },
  {
    col: "facility",
    model: "s4-rack",
    type: "Site & Facility · Storage · powder coated",
    label: "LOAD",
    moves: [
      ["■", "Stack", "Heavy at the bottom, hope at the top", 30],
      ["◎", "Location Code", "It is in A-07. It is not in A-07", 15],
    ],
    rows: [
      ["bins", "Shelving with Bins", "31 bins", "BOLTLESS", "common", "M12 lives with M10 now. They seem happy."],
      ["pegboard", "Pegboard Tool Rack", "1 gone", "STEEL", "common", "The outline of a hammer, and no hammer."],
      [
        "pallet",
        "Selective Pallet Rack",
        "2t/level",
        "TEARDROP",
        "uncommon",
        "The top level has not been audited by anyone with a fear of heights.",
      ],
      [
        "cantilever",
        "Cantilever Pipe Rack",
        "1.5t/arm",
        "HEAVY DUTY",
        "rare",
        "Holds twelve metres of pipe and its breath.",
      ],
    ],
  },
  {
    col: "facility",
    model: "s4-cctv",
    type: "Site & Facility · Security camera · night vision",
    label: "IMAGE",
    moves: [
      ["◎", "Record", "Saw who took the last doughnut", 30],
      ["▲", "Blind Spot", "Everyone knows where it is", 15],
    ],
    rows: [
      ["dome", "CCTV Dome Camera", "5MP", "IK10", "common", "Could be looking at you. That is the point."],
      ["bullet", "CCTV Bullet Camera", "4K", "IP67", "common", "Stares at the gate through rain, heat and one spider."],
      ["ptz", "CCTV PTZ Speed Dome", "30x", "IP66", "uncommon", "Turns to follow you, then loses interest."],
      ["wall", "Control Room Monitor Wall", "16 cams", "NVR 16CH", "epic", "Sixteen channels and nothing good on."],
    ],
  },
  {
    col: "facility",
    model: "s4-solar",
    type: "Site & Facility · Solar power · mono PERC",
    label: "PEAK",
    moves: [
      ["◎", "Sunny Side Up", "Works hardest when you want shade", 30],
      ["■", "Cloud Cover", "Takes the afternoon off", 15],
    ],
    rows: [
      ["panel", "Solar Panel 450 W", "450Wp", "MONO", "uncommon", "Lies in the sun all day and gets paid for it."],
      [
        "light",
        "Solar Street Light",
        "60W",
        "ALL-IN-ONE",
        "uncommon",
        "Collects daylight, gives it back to the moths.",
      ],
      ["battery", "Solar Inverter & Battery", "20kWh", "LFP", "rare", "Yesterday's sunshine, neatly stacked."],
      ["roof", "Rooftop Solar Array", "2.7kWp", "6 MODULES", "epic", "The roof finally has a job."],
    ],
  },
  {
    col: "facility",
    model: "s4-bin",
    type: "Site & Facility · Waste handling · sorted",
    label: "VOLUME",
    moves: [
      ["■", "Swallow", "Takes what you give it, judges quietly", 30],
      ["▲", "Three Points", "Misses. Walks over. Misses again", 15],
    ],
    rows: [
      ["pedal", "Pedal Bin", "12L", "STAINLESS", "common", "Opens for a foot. Closes on a sleeve."],
      ["wheelie", "Wheelie Bin 240 L", "240L", "HDPE", "common", "Rolls downhill on its own on windy Fridays."],
      ["trio", "Recycling Bin Trio", "3x70L", "SORTED", "uncommon", "The coffee cup fits none of them. It never does."],
      [
        "skip",
        "Scrap Metal Skip",
        "4m³",
        "STEEL",
        "rare",
        "Offcuts go in. Offcuts come back out when somebody needs one.",
      ],
    ],
  },
];

const pad = (n: number, w = 3) => String(n).padStart(w, "0");

function build(): { cards: CardDef[]; specs: Record<string, { model: string; mat: string }> } {
  const cards: CardDef[] = [];
  const specs: Record<string, { model: string; mat: string }> = {};
  for (const fam of FAMILIES)
    for (const [look, name, stat, grade, rarity, flavor] of fam.rows) {
      const no = cards.length + 1;
      const move = ([icon, title, text, base]: MoveSrc): CardMove => ({
        icon,
        name: title,
        text,
        value: Math.round((base * VALUE_MULT[rarity]) / 5) * 5,
      });
      const art = `${fam.model}-${look}.webp`;
      specs[art] = { model: fam.model, mat: look };
      cards.push({
        id: `S4-${pad(no)}`,
        no,
        collection: fam.col,
        name,
        rarity,
        material: grade,
        stat: { label: fam.label, value: stat },
        typeLine: fam.type,
        moves: [move(fam.moves[0]), move(fam.moves[1])],
        flavor,
        art,
        ...(no === 1 ? { firstEdition: true } : {}),
      });
    }
  return { cards, specs };
}

const built = build();
export const SERIES_4: readonly CardDef[] = built.cards;
/** Which model and look each Series 4 art file is rendered from (the build-time pipeline reads this). */
export const ART_SPECS_4: Readonly<Record<string, { model: string; mat: string }>> = built.specs;
