window.LaunchpadInstance = function(n,callback){

	let colors = {
		red:5,
		orange:9,
		green:21,
		yellow:13,
		blue:37,
		purple:49,
		pink:53,
		gray:1,
		off:0,
		blues:[37,38,39,41,42,43,45,46,47,66,67,79],
		rainbow:[5,13,21,29,37,45,53,61],
	}

	const CLEAR = '#111';

	let self = this;
	self.id = undefined;
	self.input = self.output = undefined;

	let map = [];
	let tds = [];      // simulator cells, cached so redraws don't search the page
	let sent = {};     // last colour sent to each pad, so commit only sends what changed
	let shown = [];    // last colour shown on each simulator cell
	let ripples = [];  // press ripples running across the unlit pads
	let isX = false;
	let isRotate = true;

	self.$el = $('<launchpadsim>');
	
	let $t = $('<table>').appendTo(self.$el);
	let $name = $('<launchpadname>').appendTo(self.$el).text('no launchpad');

	for(var i=0; i<8; i++){
		let $tr = $('<tr>').appendTo($t);
		map[i] = [];
		tds[i] = [];
		shown[i] = [];
		for(var j=0; j<8; j++){
			map[i][j] = 0;
			let $td = $('<td>').appendTo($tr).attr('x',j).attr('y',i).click(onLaunchpadSimulation);
			tds[i][j] = $td[0];
		}
	}

	self.reset = function(){
		if(self.input) self.input.onmidimessage = undefined;
		self.input = self.output = undefined;
		$name.text('no launchpad');
	}

	self.setOutput = function(output){

		self.output = output;
		self.id = output.id;
		sent = {}; // a new device: send every pad again
		isX = output.name.includes("X");

		// enter programmer mode
       	// different message depending on type of device
		if(isX) output.send([240,0,32,41,2,12,0,127,247]);
       	else output.send([240,0,32,41,2,13,14,1,247]);

       	$name.text(output.name);

       	self.clear();
       	self.commit();
	}

	self.setInput = function(input){
		self.id = input.id;
		self.input = input;
		input.onmidimessage = onLaunchpadMessage;

		$name.text(input.name);
	}

	self.clear = function( ){
  		for(var x=0; x<8; x++){
  			for(var y=0; y<8; y++){
  				self.setXYRGBA(x,y,0,0,0,0);
  			}
  		}
	  }

	self.setXYRGBA = function(x,y,r,g,b,a){

		if(isRotate) y = [x, x = 7-y][0]; // fancy code to swap two variables

		map[y][x] = [r,g,b,a];

		/*let id = 81-y*10+x;
		if(self.output) self.output.send([
			240,0,32,41,2,isX?12:13,3,
			3,id,r/2*a,g/2*a,b/2*a,
			247]);*/

		self.$el.attr('dirty','true');
	}

	function onLaunchpadSimulation(){

		let $td = $(this);
		let x = parseInt($td.attr('x'));
		let y = parseInt($td.attr('y'));

		let id = 81-y*10+x;
		onLaunchpadMessage({data:[144,id,5]})
	}

	// top row is 91-99
	// bottom row is 11-19
	let alpha = 'ABCDEFGHI';
	function toCoord(d){

		let n = d[1];

		let x = n%10 - 1;
		let y = 8 - Math.floor(n/10);

		if(y==-1) return ''+x;
		if(x==8) return alpha[y];

		if(isRotate) y = [7-x, x = y][0];
		
		return {x:x,y:y};
	}

	function onLaunchpadMessage(msg){


	  	let d = msg.data;

	  	//strange combo that signifies a "touchstart" on Launchpad X
	  	let bDown = d[0]==144 && d[2] > 0;
	  	//strange combo that signifies a "touchend" on Launchpad X
	  	let bUp = d[0]==144 && d[2] == 0;

	  	if(bDown) startRipple(d[1]);

	  	if(bUp || bDown){
	  		let coord = toCoord(d);
	  		callback( n,coord.x,coord.y,bDown );
	  		
	  	}
	  }

	 // ---- press ripples ----
	 // A press sends a faint ring out across the unlit pads around it, in the pressed pad's colour.
	 // Lit pads are never touched, so the puzzles' own lights always win.
	 const RIPPLE_SPEED = 16;     // pads per second
	 const RIPPLE_WIDTH = 1.1;    // pads
	 const RIPPLE_LIFE = 500;     // ms
	 const RIPPLE_STRENGTH = 0.4;  // peak brightness, 0-1
	 const RIPPLE_FRAME = 30;     // ms
	 let rippleInterval = undefined;

	 function startRipple(id){
	 	// raw pad coordinates, same as map[y][x]
	 	let x = id%10 - 1;
	 	let y = 8 - Math.floor(id/10);
	 	if(x<0 || x>7 || y<0 || y>7) return; // top row and side buttons

	 	let cell = map[y][x];
	 	let lit = cell && cell[3]>0 && (cell[0]||cell[1]||cell[2]);
	 	let rgb = lit ? [cell[0],cell[1],cell[2]] : [255,255,255];

	 	ripples.push({x:x, y:y, rgb:rgb, t0:Date.now()});

	 	if(!rippleInterval) rippleInterval = setInterval(function(){
	 		self.commit();
	 		if(!ripples.length){
	 			clearInterval(rippleInterval);
	 			rippleInterval = undefined;
	 			self.commit(); // put the last frame's ripple pads back to dark
	 		}
	 	}, RIPPLE_FRAME);
	 }

	 // the ripple light on one pad right now, as [r,g,b] (0-255)
	 function rippleAt(x,y,now){
	 	let out = [0,0,0];
	 	for(var i in ripples){
	 		let rp = ripples[i];
	 		let t = (now - rp.t0)/1000;
	 		let d = Math.sqrt((x-rp.x)*(x-rp.x) + (y-rp.y)*(y-rp.y));
	 		if(d==0) continue;
	 		let ring = 1 - Math.abs(d - t*RIPPLE_SPEED)/RIPPLE_WIDTH;
	 		if(ring<=0) continue;
	 		let k = ring * (1 - (now-rp.t0)/RIPPLE_LIFE) * RIPPLE_STRENGTH;
	 		for(var c=0; c<3; c++) out[c] = Math.min(255, out[c] + rp.rgb[c]*k);
	 	}
	 	return out;
	 }

	 self.clear();
	 
	 // Send only the pads that changed since the last commit, all in one SysEx message.
	 // (Sending all 64 pads as separate messages every frame made the Launchpads lag.)
	 self.commit = function(){
	 	let now = Date.now();
	 	ripples = ripples.filter(function(rp){ return now - rp.t0 < RIPPLE_LIFE });

	 	let specs = [];
	 	for(var x=0; x<8; x++){
  			for(var y=0; y<8; y++){
  				let cell = map[y][x];
  				let id = 81-y*10+x;

  				// unlit pads show any ripple passing over them
  				let r = cell[0], g = cell[1], b = cell[2], a = cell[3];
  				let isEmpty = !a || !(r||g||b);
  				if(isEmpty && ripples.length){
  					let rip = rippleAt(x,y,now);
  					if(rip[0]||rip[1]||rip[2]){ r = rip[0]; g = rip[1]; b = rip[2]; a = 1; }
  				}

  				let css = `rgba(${r},${g},${b},${a})`;
  				if(shown[y][x] !== css){
  					shown[y][x] = css;
  					tds[y][x].style.background = css;
  				}

  				let rgb = [
  					Math.floor(r/2*a),
  					Math.floor(g/2*a),
  					Math.floor(b/2*a),
  				];
  				let k = rgb.join(',');
  				if(sent[id] === k) continue;
  				sent[id] = k;
  				specs.push(3,id,rgb[0],rgb[1],rgb[2]);
  			}
  		}
  		if(self.output && specs.length) self.output.send([240,0,32,41,2,isX?12:13,3].concat(specs,[247]));
  		self.$el.attr('dirty','false');
	 }
}

window.LaunchpadController = function(){

	const COUNT = 2;

	let self = this;
	self.$el = $('<div>');

	let launchpads = [];
	while(launchpads.length < COUNT){
		let l = new LaunchpadInstance( launchpads.length, onLaunchpadMessage );
		l.$el.appendTo(self.$el);
		launchpads.push( l );
	}

	const RGB = {
		yellow:[255, 255, 0],
		green:[0, 255, 0],
		blue:[0, 127, 255],
		cyan:[0, 255, 255],
		purple:[127, 0, 255],
		pink:[255, 0, 127],
		red:[255, 0, 127],
		white:[255, 255, 255],
		gray:[0, 0, 0],
		off:[0, 0, 0],
		'0':[0, 0, 0],
	}

	let listeners = [];
	

	let hex = {
		red:'red',
		orange:'orange',
		green:'limegreen',
		yellow:'yellow',
		blue:'cyan',
		purple:'magenta',
		pink:'pink',
		gray:'gray',
		off:'rgba(255,255,255,0.1)',

	}
	
	navigator.requestMIDIAccess({sysex:true}).then(onMIDISuccess, onMIDIFailure);

	function onMIDIFailure(midiAccess) {
		console.log(midiAccess);
	}

	let midiAccess;
	function onMIDISuccess(access,b) {

		midiAccess = access;
        midiAccess.onstatechange = reviseMidi;
        reviseMidi();
	}

	
	function reviseMidi(e) {

		console.log('reviseMidi',e);


		//for(var l in launchpads) launchpads[l].reset();
		
		//TODO check if something has been removed

		let nOutput = 0;
		let nInput = 0;
		console.log("OUTPUTS");
		for (var output of midiAccess.outputs.values()){
			console.log('output',output.name, output.id)
			if(output.name.includes("LPX") && output.name.includes("Port 2")){
				launchpads[nOutput%launchpads.length].setOutput(output);
				nOutput++;
				console.log('	use',output.name);
				
				}
		}
		


		console.log("INPUTS");
        for (var input of midiAccess.inputs.values()){
        					console.log('input',input.name, input.id);

			if(input.name.includes("LPX") && input.name.includes("Port 2")){
				launchpads[nInput%launchpads.length].setInput(input);
				nInput++;
				console.log('	use',input.name)
			}
        }

       
	}

  

  

  /*function toData(coord,color){

  	if(typeof(color)=='string') color = colors[color];

  	if(coord.length==2){
  		let x = parseInt(coord[0]);
  		let y = parseInt(coord[1]);
  		if(isRotate) y = [x, x = y][0]; // fancy code to swap two variables
  		return [144,81-y*10+x,color];
  	} else{
  		let n = alpha.indexOf(coord);
  		if(n == -1) return [144,99-parseInt(coord)*10,color];
  		else return [144,91+n,color];
  	}
  }*/

  function onLaunchpadMessage( n, x, y, bDown ){
  	for(var l in listeners) listeners[l](n,x,y,bDown);
  }

  self.clear = function( n ){
  	launchpads[n].clear();
  }

  self.setXYRGBA = function(n,x,y,r,g,b,a){
  	launchpads[n].setXYRGBA(x,y,r,g,b,a);
  }


  self.setXY = function(n,x,y,colorName,alpha=1){
  	if(x<0 || y<0 || x>=8 || y>=8) return;
  	let rgb = RGB[colorName];
  	launchpads[n].setXYRGBA(x,y,rgb[0],rgb[1],rgb[2],alpha);
  }

  self.commit = function(n){
  	if(launchpads[n]) launchpads[n].commit();
  }

  /*self.set = function(coord,color){
  	let d = toData(coord,color);

  	if(isRotate) coord.y = [coord.x, coord.x = 7-coord.y][0]; // fancy code to swap two variables
  	
  	if(d[1]<0||d[1]>99) return; //limits of the Launchpad
  	if(launchpad) launchpad.send(d);
  	self.$el.find('[x="'+coord[0]+'"][y="'+coord[1]+'"]').css({'background':hex[color]});
  }*/

  self.listen = function(fn){
  	listeners.push(fn);
  }
	
}