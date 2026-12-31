'use strict';
// Match the item being bought before words describing where it will be used.
// These are prompts, never an inventory or compatibility lookup.
function tradeGuide(raw){
 const s=raw.toLowerCase().replace(/[‐‑‒–—-]/g,' ').replace(/\s+/g,' ').trim();
 const has=re=>re.test(s);
 const groups=[];
 const pick=(key,title,list,required=false)=>groups.push({key,title,choices:list.split('|'),menu:true,required});
 const field=(key,title,placeholder,required=false)=>groups.push({key,title,placeholder,free:true,required});
 const guide=(title,hint='Size, material or part number')=>({title,hint,groups,auto:groups.length>0});
 const knownSize=has(/(?:\d|[¼½¾])\s*(?:["″”]|in(?:ch(?:es)?)?\b|mm\b|ft\b|feet\b|cm\b)|\d\s*\/\s*\d|[¼½¾]|\d+\s*[x×]\s*\d/);
 const size=(example='Include units',title='Size')=>field('dimensions',title,example);
 const finish=()=>{if(!has(/\b(stainless|galvanized|brass|zinc|coated|phosphate|ceramic)\b/))pick('finish','Material or finish','Zinc-plated|Stainless steel|Hot-dip galvanized|Brass|Black phosphate|Exterior coated')};
 const stock=()=>pick('stock','What are you working on?','Wood|Metal|Masonry|Tile|Concrete|Plastic|Multi-material');
 const pack=(units='Individual pieces|Boxes|Packs')=>{if(!has(/\b(box(es)?|packs?|pcs|bags?|rolls?|pairs?|pieces?)\b/))pick('pack','Count by',units)};
 const power=()=>{
  if(!has(/\b(corded|cordless|pneumatic|battery powered|air powered)\b/))pick('power','Power','Cordless|Corded|Pneumatic|Manual');
  if(!has(/\b(kit|tool only|bare tool)\b/))pick('kit','What’s included?','Tool only|Kit with battery and charger|Kit with accessories');
  field('platform','Brand and model','Include battery platform if cordless')
 };
 // Accessories and tools must win over "screw", "wood", "paint", "drill", etc.
 if(has(/\b(hole saws?|holesaws?|hole cutters?)\b/)){
  if(!knownSize)size('Diameter, e.g. 2⅛″','Cut diameter');
  stock();pick('arbor','Arbor','Cup only|With arbor|Complete kit');return guide('Hole saw details')
 }
 if(has(/\b(?:screw ?driver|driver|screw|torx|phillips|impact|ph2|t25|square) bits?\b/)){
  pick('tip','Tip','PH1|PH2|PH3|T15|T20|T25|T30|SQ1|SQ2|Slotted');
  if(!knownSize)size('e.g. 2″','Bit length');pick('rating','Rating','Impact-rated|Standard');return guide('Driver bit details')
 }
 if(has(/\bbits?\b/)){
  if(!has(/\b(drill|masonry|spade|auger|router|step|forstner|sds)\b/))pick('bit','Which kind of bit?','Drill|Driver|Masonry|Spade|Auger|Router|Step bit');
  size('Diameter × length or tip code');stock();pick('shank','Shank','Round|Hex|SDS-plus|SDS-max');return guide('Bit details')
 }
 if(has(/\b(blades?|sawzall blades?)\b/)){
  if(!has(/\b(circular|reciprocating|band ?saw|jigsaw|utility|oscillating|miter|sawzall)\b/))pick('blade','Which tool?','Circular saw|Reciprocating saw|Band saw|Jigsaw|Oscillating tool|Utility knife|Table saw|Miter saw');
  size('Length or diameter and arbor');stock();
  field('teeth','Teeth or grit','Tooth count, TPI or grit');return guide('Blade details','Saw model and mounting style')
 }
 if(has(/\b(screw ?drivers?|nut drivers?)\b/)){
  pick('tip','Tip style','Phillips|Slotted|Square|Torx|Hex|Multi-bit');size('Tip size × shaft length');return guide('Driver details')
 }
 if(has(/\b(tape measures?|measuring tapes?|levels?|squares?|chalk lines?)\b/)){
  if(!knownSize)size('Length with units','Length');return guide('Measuring tool','Style, brand or model')
 }
 if(!has(/\b(?:hammer drills?|rotary hammers?|impact wrenches?|hose clamps?)\b/)&&has(/\b(wrenches?|wrench|sockets?|ratchets?|pliers|hammers?|mallets?|snips|scrapers?|chisels?|clamps?|trowels?|putty knives|putty knife|utility knives|utility knife|pipe cutters?|wire strippers?|crimpers?|shovels?|pry bars?|crowbars?|benders?|ladders?)\b/)){
  if(has(/\b(sockets?|ratchets?)\b/)){pick('drive','Drive size','¼″ drive|⅜″ drive|½″ drive|¾″ drive');pick('depth','Depth','Shallow|Deep');pick('rated','Use','Impact|Hand')}
  else if(has(/\bwrench(es)?\b/)&&!has(/\b(pipe|torque|adjustable|combination|impact|socket)\b/))pick('tool','Wrench style','Adjustable|Combination|Pipe|Torque|Socket|Impact');
  size('Size, capacity or weight');return guide('Tool details','Exact style, brand or model')
 }
 if(has(/\b(batteries|battery packs?|battery|chargers?)\b/)){
  field('platform','Brand and platform','Exact battery family or model');size('Voltage and amp-hours','Battery rating');return guide('Battery or charger')
 }
 if(has(/\b(drills?|saws?|impact wrenches?|screw guns?|screwguns?|impact drivers?|impacts?|rotary hammers?|grinders?|sanders?|routers?|nailers?|nail guns?|staplers?|compressors?|blowers?|shop vacs?|multi ?tools?|heat guns?|jackhammers?)\b/)&&!has(/\b(discs?|wheels?)\b/)){
  if(/^drills?$/.test(s))pick('tool','Drill type','Drill/driver|Hammer drill|Rotary hammer|Right-angle drill');
  if(/^saws?$/.test(s))pick('tool','Saw type','Circular|Reciprocating|Band saw|Jigsaw|Miter|Table');
  power();return guide('Tool details','Tool size, chuck, blade or other requirements')
 }
 if(has(/\b(caulk(?:ing)? guns?|grease guns?|paint sprayers?|spray guns?)\b/)){
  pick('power','Power','Manual|Cordless|Pneumatic|Corded');size('Capacity or tip size');return guide('Tool details')
 }
 if(has(/\b(anchors?|tapcons?)\b/)){
  if(!has(/\b(wedge|sleeve|toggle|drop in|screw anchor|tapcons?)\b/))pick('anchor','Anchor type','Wedge|Sleeve|Drop-in|Screw anchor|Toggle|Plastic|Hollow wall|Adhesive');
  pick('stock','Base material','Concrete|Block|Brick|Drywall|Wood');size('Diameter × length');finish();return guide('Anchor details','Exact model or required rating')
 }
 if(has(/\b(screws?|srews?|skrews?|sc(r)?ews)\b/)&&!has(/\b(couplings?|connectors?|fittings?|terminals?|caps?|drivers?|guns?|extractors?|eye bolts?)\b/)){
  const knownType=has(/\b(drywall|wood|timber|deck|decking|machine|sheet metal|self drilling|self tapping|concrete|masonry|structural|lag|cabinet|roofing|set|trim|tek|tek[s]|pocket hole|flooring|framing|cement board|construction|metal stud)\b/);
  if(!knownType)pick('screw','What kind of screw?','Wood|Drywall|Deck|Machine|Sheet metal|Self-drilling|Self-tapping|Concrete|Structural|Lag|Cabinet|Roofing|Trim|Set screw',true);
  const diameter=has(/#\s*\d|\bm\d+|\bno\.?\s*\d|(?:\d|[¼½¾])\s*(?:"|″|in|mm)?\s*[×x]\s*\d/);
  if(!diameter||!knownSize)field('screwSize',diameter?'Length':knownSize?'Diameter or thread':'Diameter × length',diameter?'e.g. 2″ or 25 mm':knownSize?'e.g. #8 or M6':'e.g. #8 × 2″ or M6 × 25 mm');
  if(!has(/\b(phillips|philips|torx|star|slotted|square drive|robertson|pozidriv|t\d\d|ph\d)\b/))pick('drive','Drive','Phillips|Star / Torx|Square drive|Hex|Slotted|Hex socket|Combination');
  if(!has(/\b(flat|round|pan|bugle|truss|wafer|countersunk|hex washer|button|trim) ?(head)?\b/))pick('head','Head','Flat head|Pan head|Bugle head|Hex washer head|Round head|Truss head|Wafer head|Trim head|Button head');
  if(!has(/\b(coarse|fine|hi lo)\b/))pick('thread','Thread or point','Coarse thread|Fine thread|Hi-lo thread|Sharp point|Drill point');
  finish();pack();return guide('Screw details','Part number or pack count')
 }
 if(has(/\b(bolts?|washers?|nuts?|threaded rods?|all ?thread)\b/)&&!has(/\b(wire nuts?|washing machines?)\b/)){
  if(/^bolts?$/.test(s))pick('bolt','Bolt type','Hex bolt|Carriage bolt|Eye bolt|U-bolt|Flange bolt|Lag bolt');
  if(/^nuts?$/.test(s))pick('nut','Nut type','Hex nut|Locknut|Wing nut|Coupling nut');
  if(/^washers?$/.test(s))pick('washer','Washer type','Flat|Fender|Lock|Sealing');
  size('Diameter, pitch and length','Thread and size');finish();pack();return guide('Hardware details','Grade, part number or pack count')
 }
 if(has(/\b(nails?|staples?|brads?)\b/)){
  pick('nail','Type','Framing|Finish|Brad|Roofing|Common|Masonry|Staple');size('Gauge × length');
  pick('tool','Installation','Hand driven|Strip|Coil');finish();pack();return guide('Fastener details','Angle, collation or nailer model')
 }

 if(has(/\b(sandpaper|abrasives?|discs?|grinding wheels?|cut ?off wheels?|sanding belts?)\b/)){
  pick('shape','Style','Sheet|Disc|Belt|Grinding wheel|Cut-off wheel|Flap disc');size('Dimensions, bore or hole pattern');field('grit','Grit or rating','Grit, wheel type or RPM');return guide('Abrasive details')
 }
 if(has(/\b(gloves?|safety glasses|goggles|hard hats?|masks?|respirators?|cartridges?|earplugs?|harnesses?|safety vests?|ppe)\b/)){
  size('Fit or size');field('rating','Required rating','As printed on the label');pack('Each|Pairs|Packs|Boxes');return guide('Safety gear','Exact manufacturer and model')
 }
 if(has(/\b(tapes?|taping)\b/)){
  if(!has(/\b(painter|painters|masking|duct|foil|electrical|thread|drywall|mesh|packing|flashing)\b/))pick('tape','Tape type','Painter’s|Duct|Electrical|Thread seal|Foil|Drywall paper|Drywall mesh|Flashing|Packing');
  size('Width × roll length');return guide('Tape details','Brand, color or rating')
 }
 if(has(/\b(caulks?|sealants?|silicone|adhesives?|glue|pvc cement|cpvc cement|solvent cement|construction adhesive|spray foam|expanding foam)\b/)){
  pick('application','For use on','Wood|PVC|CPVC|Metal|Concrete|Glass|Tile|Windows and doors|Multi-surface');
  size('Tube or can size');return guide('Sealant or adhesive','Exact product, color and cure type')
 }
 if(has(/\b(air filters?|furnace filters?|hvac filters?|filters?)\b/)){
  size('Width × height × depth from label');field('rating','Rating or model','e.g. MERV as printed');return guide('Filter details')
 }
 if(has(/\b(ducts?|ductwork|ducting|registers?|grilles?|vents?|diffusers?|line sets?|hvac)\b/)){
  pick('shape','Style','Round|Rectangular|Flexible|Rigid|Insulated');size('Diameter or width × height × length');return guide('HVAC details','Gauge, rating, insulation or model')
 }
 if(has(/\b(brush(es)?|rollers?|roller covers?|paint trays?)\b/)){
  pick('tool','Style','Angled brush|Flat brush|Roller cover|Roller frame|Tray');size('Width, nap or handle size');return guide('Painting tools','Material or brand')
 }
 if(has(/\b(paints?|primer|stains?|enamel|varnish)\b/)&&!has(/\b(pvc|cpvc)\b/)){
  if(!has(/\b(interior|exterior)\b/))pick('use','Where?','Interior|Exterior');
  if(!has(/\b(flat|matte|gloss|satin|eggshell)\b/))pick('sheen','Sheen','Flat|Matte|Eggshell|Satin|Semi-gloss|Gloss');
  field('color','Brand and color code','Exact color name or code');pick('volume','Can size','Sample|1 quart|1 gallon|5 gallons');return guide('Paint details')
 }
 if(has(/\b(sheet metal|metal sheets?|flat bars?|angle iron|steel plate|steel tube|metal studs?)\b/)){
  field('material','Metal or finish','Material, alloy or finish');size('Width × length');field('gauge','Thickness or gauge','Include units');return guide('Metal stock')
 }
 if(has(/\b(buckets?|pails?|bins?|tarps?|drop cloths?|trash bags?)\b/)){
  size('Dimensions or capacity');field('material','Material or weight','Type or thickness');return guide('Supply details')
 }
 if(has(/\b(extension cords?|power cords?|cords?|power strips?)\b/)){
  field('length','Length','Include units');field('rating','Gauge and rating','Wire gauge and required rating');return guide('Cord details','Plug type or model number')
 }
 if(has(/\b(hose clamps?|cable ties?|zip ties?|straps?|pipe hangers?|hangers?|fasteners?)\b/)){
  size('Size and length');field('material','Style and material','Type and finish');pack();return guide('Fastener details')
 }
 if(has(/\b(drywall mud|joint compound|mud|spackle)\b/)){
  pick('compound','Compound','Ready-mixed|Setting 20|Setting 45|Setting 90|Lightweight|Topping');size('Bag or pail weight');return guide('Compound details')
 }
 if(has(/\b(drywall|sheet ?rock|wallboard|gypsum board|cement board|backer board|plywood|osb|mdf|sheathing)\b/)){
  const gypsum=has(/\b(drywall|sheet ?rock|wallboard|gypsum)\b/);
  if(!has(/\d+\s*\/\s*\d|[¼½¾]/))pick('thick','Thickness',gypsum?'¼″|⅜″|½″|⅝″':'¼″|⅜″|7/16″|15/32″|½″|⅝″|23/32″|¾″');
  if(!has(/4\s*[×x]/))pick('sheet','Sheet size','4 × 8 ft|4 × 10 ft|4 × 12 ft');
  if(gypsum)pick('board','Type','Standard|Type X|Mold-resistant|Lightweight');
  return guide(gypsum?'Drywall details':'Sheet details','Grade, edge or exact product')
 }
 if(has(/\b(lumber|studs?|timbers?|boards?|posts?|decking|joists?|planks?|\d{1,2}\s*[x×]\s*\d{1,2})\b/)&&!has(/\b(pipe|tile|wire|box|filter|conduit|fitting|cable)\b/)){
  if(!has(/\d\s*[x×]\s*\d/))size('e.g. 2 × 4','Nominal size');
  if(!has(/\d\s*(?:ft|feet|foot|[′'])|\d\s*[x×]\s*\d+\s*[x×]\s*\d/))pick('length','Length','8 ft|10 ft|12 ft|14 ft|16 ft|20 ft');
  if(!has(/\b(treated|untreated|steel|metal)\b/))pick('treatment','Material','Untreated wood|Pressure-treated wood|Composite|Metal');
  return guide('Board or stud details','Species, grade or gauge')
 }
 if(has(/\b(shingles?|roofing|roof felt|underlayment|flashing|gutters?|siding)\b/)){
  if(has(/\bshingles?\b/))pick('style','Shingle type','Architectural|3-tab|Hip and ridge|Starter');
  size('Dimensions or coverage');field('color','Product and color','Brand, series and color');pack('Pieces|Bundles|Squares|Rolls');return guide('Exterior materials')
 }
 if(has(/\b(concrete|mortar|cement|grout|thin ?set|stucco|masonry|rebar|pavers?|bricks?|cinder blocks?|cmu|sand|gravel|mulch)\b/)){
  if(/^cement$/.test(s))pick('cement','Which cement?','Portland cement|Masonry cement|PVC cement|CPVC cement|Contact cement');
  size('Dimensions or bag weight');field('rating','Product or grade','Exact mix, grade or color');pack('Pieces|Bags|Pallets|Cubic yards');return guide('Material details')
 }
 if(has(/\b(insulation|batts?|foam board)\b/)){
  pick('material','Form','Batt|Roll|Rigid board|Loose fill');field('rating','R-value','Rating as specified');size('Width × length × thickness');return guide('Insulation details')
 }
 if(has(/\b(tile|tiles|flooring|laminate|vinyl flooring|carpet|baseboard|molding|trim)\b/)){
  size('Dimensions and thickness');field('color','Collection and color','Exact finish or shade');pack('Pieces|Boxes|Rolls|Square feet');return guide('Finish details')
 }
 if(has(/\b(hinges?|handles?|knobs?|locks?|deadbolts?|latches?|brackets?|doors?|windows?|drawer slides?)\b/)){
  size('Dimensions or hole spacing');field('finish','Finish or color','Finish to match');return guide('Hardware details','Brand, model and handing')
 }
 if(has(/\b(breakers?|receptacles?|outlets?|thhn|thwn|xhhw|building wire)\b/))return null;
 if(has(/\b(wires?|cables?|romex|mc cable|conductors?)\b/)&&!has(/\b(wire nuts?|connectors?|ties?)\b/)){
  field('gauge','Gauge and conductors','As printed on cable');field('length','Length per cut','Length and units');field('rating','Type and rating','Jacket, material or rating');return guide('Wire or cable','Color, brand or item number')
 }
 if(has(/\b(switches|switch|dimmers?|light bulbs?|lights?|fixtures?|fuses?|junction boxes|junction box|wire nuts?)\b/)){
  field('rating','Type and rating','Exact rating on label');size('Size or configuration');return guide('Electrical details','Model, finish or color')
 }
 if(has(/\b(e\.?\s*m\.?\s*t|electrical metallic tubing)\b/))return null;
 if(has(/\b(pipes?|tubing|fittings?|couplings?|couplers?|elbows?|tees?|adapters?|adaptors?|reducers?|valves?|nipples?|bushings?|conduit|unions?|caps?|pvc|cpvc|pex|drains?|faucets?|hoses?|connectors?)\b/)){
  const straight=has(/\b(pipes?|tubing|conduit)\b/)&&!has(/\b(fittings?|couplings?|elbows?|tees?|valves?|adapters?|connectors?|caps?)\b/);
  if(!has(/\b(pvc|cpvc|pex|abs|copper|brass|steel|iron|rigid|imc|flex|electrical|plumbing)\b/))pick('system','What is it for?','Water supply|Drain or vent|Electrical conduit|HVAC|Irrigation');
  if(!has(/\b(pvc|cpvc|pex|abs|copper|brass|steel|iron|rigid|imc|flex)\b/))pick('material','Material','PVC|CPVC|ABS|Copper|PEX|Brass|Steel|Cast iron|EMT');
  if(straight){size('Diameter × length');field('rating','Grade or schedule','Schedule, type or rating')}
  else{
   if(!knownSize||has(/\breduc/))size('e.g. ¾″ × ½″','Size at each end');
   if(has(/\belbows?\b/)&&!has(/\b(45|90)\b/))pick('angle','Angle','45°|90°|22.5°');
   if(!has(/\b(press|sweat|crimp|threaded|hub|npt|push fit|compression)\b/))pick('joint','Connection','Female threaded|Male threaded|Hub / socket|Press|Sweat|Crimp|Expansion|Push-fit|Compression|Rain-tight compression|Set-screw');
  }
  return guide(straight?'Pipe details':'Fitting details','Exact type, schedule or part number')
 }
 return null
}
