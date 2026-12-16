// Two-player clone of the fire puzzle (FireSuppression / PowerDiverter fire mode).
// It takes over BOTH screens and BOTH Launchpads: each player sees the same ship,
// and a door only opens while BOTH players are holding its button down.
// Uses the shared ship data (ShipLayout, ShipRooms, dirs, FireSuppressionPuzzles) from PowerDiverter.js.

window.TwinFireSuppression = function( launchpads, callbackComplete, nPuzzle ){

	if( !launchpads ) launchpads = [0,1];

	let puzzle = FireSuppressionPuzzles[ (nPuzzle||0) % FireSuppressionPuzzles.length ];

	let self = this;
	self.views = []; // one view per Launchpad / screen
	self.$els = [];

	const W = 950/50;
	const H = 850/50;
	const GRID = 40;
	const UNIT = 'px';
	const S = 100;
	const C = 15;

	const audio = new AudioContext();
	audio.add('blip','./audio/sfx-blip.mp3');
	audio.add('error','./audio/sfx-error.mp3');
	audio.add('correct','./audio/sfx-correct.mp3');
	audio.add('vent','./audio/sfx-vent.mp3', 0.5);

	// which door pads each player is holding: held[nView]['x,y'] = true
	let held = launchpads.map(function(){ return {} });

	function makeView( nView ){

		let view = { n:nView, launchpad:launchpads[nView] };

		view.$el = $('<power twin>');
		view.$scroller = $('<scroller>').appendTo(view.$el);
		view.$msg = $('<msg>').appendTo(view.$el).text('ALL SYSTEMS NOMINAL');

		view.$svgMap = $(window.FloorplanSVG).css({width:W*GRID+UNIT,height:H*GRID+UNIT});
		$('<floorplan>').appendTo(view.$scroller).append(view.$svgMap);

		$(`<svg class='power-network power-frame' viewbox="0 0 100 100" width=${8*GRID}${UNIT} height=${8*GRID}${UNIT}>
				<g class="frame-group">
				    <path class="frame" vector-effect="non-scaling-stroke" d="M${0},${C} L${0},${0} L${C},${0}"/>
				    <path class="frame" vector-effect="non-scaling-stroke" d="M${S},${C} L${S},${0} L${S-C},${0}"/>
				    <path class="frame" vector-effect="non-scaling-stroke" d="M${0},${S-C} L${0},${S} L${C},${S}"/>
				    <path class="frame" vector-effect="non-scaling-stroke" d="M${S},${S-C} L${S},${S} L${S-C},${S}"/>
				 </g>
			</svg>`).appendTo(view.$el);

		for(var r=0; r<ShipLayout.length; r++){
			let $r = $('<power-row>').appendTo(view.$scroller);
			for(var c=0; c<ShipLayout[r].length; c++){
				$('<power-cell>').appendTo($r).attr('x',c).attr('y',r).attr('type',ShipLayout[r][c]==' '?'o':ShipLayout[r][c]);
			}
		}

		return view;
	}

	for(var v=0; v<launchpads.length; v++){
		self.views[v] = makeView(v);
		self.$els[v] = self.views[v].$el;
	}
	self.$el = self.views[0].$el;

	let model = undefined;

	function key(actor){ return (actor.x-model.x) + ',' + (actor.y-model.y) }

	function heldBy(actor){
		let k = key(actor);
		return held.map(function(h){ return h[k]?true:false });
	}

	function updateDoors(){
		for(var a in model.actors){
			let actor = model.actors[a];
			if(actor.type!='door') continue;
			let wasOpen = actor.open;
			actor.open = heldBy(actor).every(function(b){ return b });
			if(actor.open && !wasOpen && actor.isAirlock) audio.play('vent',true);
		}
	}

	function redraw(){

		for(var v in self.views) window.launchpad.clear( self.views[v].launchpad );

		if(!model) return;

		let isFire = false;
		let isDoorAt = {};
		let flash = flashOn; // quick on/off for doors the other crew is holding

		// doors first so they override fires sitting in their doorway
		for(var a in model.actors) if(model.actors[a].type=='door') isDoorAt[ model.actors[a].x+'-'+model.actors[a].y ] = model.actors[a];

		for(var a in model.actors){

			let actor = model.actors[a];
			let icon = actor.type;

			if(actor.type=='fire') isFire = true;

			if(actor.type=='door'){
				let h = heldBy(actor);
				actor.$el.css('background-image','url(./img/icon/icon-door'+(actor.open?'-open':'')+'.svg)');
				for(var v in self.views){
					let mine = h[v];
					let theirs = h.some(function(b,i){ return b && i!=v });
					actor.$els[v].attr('held', actor.open?'both':mine?'mine':theirs?'theirs':'none');
				}
			} else {
				actor.$el.css('background-image','url(./img/icon/icon-'+icon+'.svg)');
			}

			actor.$el.css({transform:(actor.type=='fire'?'scale('+actor.intensity/100+') ':'')+'rotate('+(actor.dir||0)*45+'deg)'});

			for(var v in self.views){
				let color;
				let door = isDoorAt[ actor.x+'-'+actor.y ];
				if(door){
					let h = heldBy(door);
					let mine = h[v];
					let theirs = h.some(function(b,i){ return b && i!=v });
					if(door.open) color = 'pink';            // open: both holding
					else if(mine) color = 'white';           // waiting on the other crew
					else if(theirs) color = flash?'blue':'off'; // the other crew is waiting on you: flash quickly
					else color = 'blue';                     // shut
				} else {
					color = (actor.type=='fire')?'yellow':'blue';
				}
				window.launchpad.setXY( self.views[v].launchpad, actor.x-model.x, actor.y-model.y, color );
			}
		}

		if(!isFire){
			model = undefined;
			for(var v in self.views) self.views[v].$el.find('power-actor').off();
			setTimeout(doCompleteLevel,700);
		}

		for(var v in self.views) window.launchpad.commit( self.views[v].launchpad );
	}

	function doCompleteLevel(){
		audio.play('correct',true);
		dumpLevel();
		self.turnOnOff(false);
		if( callbackComplete ) callbackComplete();
	}

	function dumpLevel(){
		for(var v in self.views){
			let view = self.views[v];
			view.$msg.text('ALL SYSTEMS NOMINAL');
			view.$el.find('power-actor').off().remove();
			view.$svgMap.find('.active').removeClass('active powered');
			window.launchpad.clear( view.launchpad );
			window.launchpad.commit( view.launchpad );
		}
		held = launchpads.map(function(){ return {} });
		model = undefined;
	}

	function doPuzzle( puzzle ){

		dumpLevel();

		model = {
			x:puzzle.x,
			y:puzzle.y,
			isRoomSealed:{},
			actors:{},
		};

		for(var r in ShipRooms) model.isRoomSealed[r] = true;

		for(var n in puzzle.actors ){
			let source = puzzle.actors[n];
			model.actors[n] = {};
			for(var p in source) model.actors[n][p] = source[p];
			if(model.actors[n].type=='door') model.actors[n].open = false;
		}

		for(var v in self.views){
			let view = self.views[v];
			view.$msg.text(`GRID ${model.x}-${model.y}`);
			view.$scroller.css({
				'transform':'scale(1)',
				'left':-model.x*GRID+UNIT,
				'top':-model.y*GRID+UNIT
			});
		}

		for(var a in model.actors) spawnActor(model.actors[a]);

		audio.play('error',true);

		redraw();
	}

	function spawnActor(actor){

		actor.$els = [];

		for(var v in self.views){
			let nView = parseInt(v);
			let $el = $('<power-actor>')
			.appendTo(self.views[v].$el.find('power-cell[x="'+(actor.x)+'"][y="'+(actor.y)+'"]'))
			.attr('type',actor.type)
			.click(function(e){
				e.preventDefault();
				// on screen, a click toggles this side's hold (handy for testing without Launchpads)
				if(actor.type=='door') toggleHold(nView, actor.x-model.x, actor.y-model.y);
			});
			actor.$els[v] = $el;
		}

		// one jQuery set covering this actor on every screen
		actor.$el = $(actor.$els.map(function($e){ return $e[0] }));

		if(actor.type=='fire') actor.$el.css('transform','scale('+actor.intensity/100+')');
	}

	function isDoorPad(x,y){
		for(var a in model.actors){
			let actor = model.actors[a];
			if(actor.type=='door' && actor.x-model.x==x && actor.y-model.y==y) return true;
		}
		return false;
	}

	function setHold(nView,x,y,b){
		if(!model || !isDoorPad(x,y)) return;
		let k = x+','+y;
		if(b == (held[nView][k]?true:false)) return;
		if(b) held[nView][k] = true;
		else delete held[nView][k];
		audio.play('blip',true);
		updateDoors();
		redraw();
	}

	function toggleHold(nView,x,y){
		if(!model) return;
		setHold(nView,x,y,!held[nView][x+','+y]);
	}

	// press = start holding. The Launchpad simulator only sends presses, so a second press lets go.
	self.triggerXY = function(x,y,nView=0){
		if(!model) return;
		if(held[nView][x+','+y]) setHold(nView,x,y,false);
		else setHold(nView,x,y,true);
	}

	self.untriggerXY = function(x,y,nView=0){
		setHold(nView,x,y,false);
	}

	// ---- fire + airlock simulation, as in the single-player fire puzzle ----

	function ventAirlock(door){
		for(var r in door.rooms){
			let iRoom = door.rooms[r];
			if(!model.isRoomSealed[iRoom]) continue;
			model.isRoomSealed[iRoom] = false;

			let doors = ShipRooms[iRoom].doors;
			for(var d in doors){
				let iDoor = doors[d];
				if( model.actors[iDoor] && model.actors[iDoor].open ){
					model.actors[iDoor].isSealed = false;
					ventAirlock(model.actors[iDoor]);
				}
			}
		}
	}

	function step(){

		if(!model) return;

		for(var r in model.isRoomSealed) model.isRoomSealed[r] = true;
		for(var a in model.actors) if(model.actors[a].type=='door') model.actors[a].isSealed = true;

		for(var a in model.actors) if(model.actors[a].type=='door' && model.actors[a].open && model.actors[a].isAirlock) ventAirlock(model.actors[a]);

		for(var a in model.actors) if(model.actors[a].type=='fire') stepFire(model.actors[a]);

		for(var a in model.actors){
			if(model.actors[a].type=='fire' && model.actors[a].intensity<20){
				model.actors[a].$el.remove();
				delete model.actors[a];
			}
		}

		redraw();
	}

	function stepFire( actorSource ){
		let iRoom = ShipLayout[actorSource.y][actorSource.x];

		let isSealedRoom = ( ShipRooms[iRoom] && model.isRoomSealed[iRoom] )?true:false;
		let isSealedDoor = ( actorSource.door && actorSource.door.isSealed )?true:false;

		if(isSealedRoom || isSealedDoor) actorSource.intensity += 5;
		else actorSource.intensity -= 5;

		if(actorSource.intensity>100){

			let iDir = Math.floor(Math.random()*dirs.length);

			if(actorSource.door){
				iDir = actorSource.door.dir;
				if(Math.random()>0.5) iDir = (actorSource.door.dir+4)%dirs.length;
			}

			let dir = dirs[iDir];
			let x = actorSource.x+dir.x;
			let y = actorSource.y+dir.y;

			let iSpread = ShipLayout[y]?ShipLayout[y][x]:undefined;

			let actorSpread = undefined;
			let actorFire = undefined;
			for(var b in model.actors){
				if(model.actors[b].x == x && model.actors[b].y == y){
					if(model.actors[b].type=='fire') actorFire = model.actors[b];
					else actorSpread = model.actors[b];
				}
			}

			let spreadToOwnRoom = (iRoom==iSpread);
			let spreadIntoDoor = ( actorSpread != undefined && actorSpread.type=='door' && actorSpread.open );
			let spreadOutOfDoor = ( iRoom == '+' && iSpread != undefined && iSpread != ' ' && iSpread != '*');

			if( !actorFire && (spreadIntoDoor || spreadToOwnRoom || spreadOutOfDoor)){
				let spread = {type:'fire',x:x,y:y,intensity:20};
				if(spreadIntoDoor) spread.door = actorSpread;
				model.actors['anon-'+Math.random()] = spread;
				spawnActor(spread);
			}

			actorSource.intensity = 90;
		}
	}

	const FLASH = 50; // ms per on/off of a door the other crew is holding
	let flashOn = true;
	let interval = undefined;
	let flashInterval = undefined;
	self.turnOnOff = function(b){
		clearInterval(interval);
		clearInterval(flashInterval);
		if(b){
			interval = setInterval(step,100);
			flashInterval = setInterval(function(){
				flashOn = !flashOn;
				redraw();
			},FLASH);
			redraw();
		} else {
			for(var v in self.views){
				window.launchpad.clear( self.views[v].launchpad );
				window.launchpad.commit( self.views[v].launchpad );
			}
		}
	}

	if(puzzle){
		doPuzzle(puzzle);
		self.turnOnOff(true);
	}
}
