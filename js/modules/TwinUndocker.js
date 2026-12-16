// Two-player clone of the Undocker. It takes over BOTH screens and BOTH Launchpads.
// A clamp only releases when BOTH players hold its button down together for HOLD_TIME;
// let go early and it springs back shut. Once released, a clamp stays open.

window.TwinUndocker = function( launchpads, callbackComplete, nPuzzle ){

	if( !launchpads ) launchpads = [0,1];

	const HOLD_TIME = 1500; // ms both crews must hold a clamp together
	const TICK = 50;

	const W = 950/50 * 0.6;
	const H = 850/50 * 0.6;
	const GRID = 40;
	const UNIT = 'px';

	const DOCKERS = [
		{x:0,y:1},
		{x:7,y:1},
		{x:7,y:6},
		{x:0,y:6},
	]

	let self = this;
	self.views = [];
	self.$els = [];

	const audio = new AudioContext();
	audio.add('blip','./audio/sfx-blip.mp3');
	audio.add('correct','./audio/sfx-correct.mp3');
	audio.add('good','./audio/sfx-good.mp3');

	let isLive = nPuzzle != undefined;
	let isDone = false;

	let clamps = DOCKERS.map(function(d){ return { x:d.x, y:d.y, open:false, progress:0, $els:[] } });
	let held = launchpads.map(function(){ return {} }); // held[nView]['x,y']

	for(var v=0; v<launchpads.length; v++){
		let nView = v;
		let view = { n:v, launchpad:launchpads[v] };

		view.$el = $('<undocker twin>');
		let $floorplan = $('<floorplan>').appendTo(view.$el);
		$(window.FloorplanSVG).css({width:W*GRID+UNIT,height:H*GRID+UNIT}).appendTo($floorplan);

		for(var i=0; i<clamps.length; i++){
			let clamp = clamps[i];
			clamp.$els[v] = $('<clamp>').appendTo(view.$el).css({
				left: (clamp.x + 0.5) * GRID + 'px',
				top: (clamp.y + 0.5) * GRID + 'px',
				transform: 'rotate('+i*90+'deg)'
			}).click(function(){
				// on screen, a click toggles this side's hold (handy for testing without Launchpads)
				toggleHold(nView, clamp.x, clamp.y);
			});
		}

		self.views[v] = view;
		self.$els[v] = view.$el;
	}
	self.$el = self.views[0].$el;

	function clampAt(x,y){
		for(var c in clamps) if(clamps[c].x==x && clamps[c].y==y) return clamps[c];
		return undefined;
	}

	function heldBy(clamp){
		let k = clamp.x+','+clamp.y;
		return held.map(function(h){ return h[k]?true:false });
	}

	function setHold(nView,x,y,b){
		if(isDone || !isLive) return;
		let clamp = clampAt(x,y);
		if(!clamp || clamp.open) return;
		let k = x+','+y;
		if(b == (held[nView][k]?true:false)) return;
		if(b) held[nView][k] = true;
		else delete held[nView][k];
		audio.play('blip',true);
		render();
	}

	function toggleHold(nView,x,y){
		setHold(nView,x,y,!held[nView][x+','+y]);
	}

	// press = start holding. The Launchpad simulator only sends presses, so a second press lets go.
	self.triggerXY = function(x,y,nView=0){
		setHold(nView,x,y,!held[nView][x+','+y]);
	}

	self.untriggerXY = function(x,y,nView=0){
		setHold(nView,x,y,false);
	}

	let flashOn = true;

	function tick(){
		if(isDone) return;

		flashOn = !flashOn; // one tick on, one tick off

		for(var c in clamps){
			let clamp = clamps[c];
			if(clamp.open) continue;

			if(heldBy(clamp).every(function(b){ return b })){
				clamp.progress = Math.min(1, clamp.progress + TICK/HOLD_TIME);
				if(clamp.progress>=1){
					clamp.open = true;
					audio.play('good',true);
					for(var h in held) delete held[h][clamp.x+','+clamp.y];
				}
			} else {
				clamp.progress = 0; // let go early and it springs back
			}
		}

		render();

		if(clamps.every(function(c){ return c.open })){
			isDone = true;
			clearInterval(interval);
			setTimeout(function(){
				audio.play('correct',true);
				clearPads();
				if(callbackComplete) callbackComplete();
			},500);
		}
	}

	function render(){
		let flash = flashOn; // quick on/off for clamps the other crew is holding

		for(var v in self.views){
			let view = self.views[v];
			if(isLive) window.launchpad.clear(view.launchpad);

			for(var c in clamps){
				let clamp = clamps[c];
				let h = heldBy(clamp);
				let mine = h[v];
				let theirs = h.some(function(b,i){ return b && i!=v });

				let state = clamp.open?'open':(mine&&theirs)?'both':mine?'mine':theirs?'theirs':'none';
				clamp.$els[v]
					.toggleClass('open', clamp.open)
					.attr('held', state)
					.css('--p', clamp.open?1:clamp.progress);

				if(!isLive) continue;

				let color = 'red', alpha = 1;
				if(state=='open') color = 'blue';
				else if(state=='both') { color = 'yellow'; alpha = 0.3 + 0.7*clamp.progress; }
				else if(state=='mine') color = 'white';
				else if(state=='theirs') color = flash?'red':'off';

				window.launchpad.setXY(view.launchpad, clamp.x, clamp.y, color, alpha);
			}

			if(isLive) window.launchpad.commit(view.launchpad);
		}
	}

	function clearPads(){
		for(var v in self.views){
			window.launchpad.clear(self.views[v].launchpad);
			window.launchpad.commit(self.views[v].launchpad);
		}
	}

	let interval = undefined;
	self.turnOnOff = function(b){
		clearInterval(interval);
		if(b && !isDone && isLive){
			interval = setInterval(tick,TICK);
			render();
		} else if(!b) {
			clearPads();
		}
	}

	render();
	self.turnOnOff(true);
}
