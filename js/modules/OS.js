
window.sendEvent = function(evt,data){
	window.socket.send({
		type:'fire_event',
		event_type:evt,
		event_data:data,
	});
}



window.OSType = function(text){
	const audio = new AudioContext();
	audio.add('type','./audio/sfx-type.mp3', 1);

	let self = this;
	self.$el = $('<span>');

	let n = 0;
	let int = setInterval(function(){
		n++;
		self.$el.text(text.substr(0,n));
		audio.play('type',true);
		if(n>=text.length) clearInterval(int);
	},50)
}

window.OSPanel = function( c, label ){

	const DEFAULTCOLOR = 'yellow';

	let self = this;
	self.$el = $(`
		<ospanel>
			<osvert>
				<ossegment bg=${c}></ossegment>
				<ossegment bg=${c} style="opacity:0.8; margin: var(--border) 0px var(--border)"></ossegment>
				<ossegment bg=${c}></ossegment>
			</osvert>		
			<osmiddle>
				<oshorz>
					<ossegment bg=${c}></ossegment>
					<ossegment bg=${c} style="border-radius:calc( var(--grid) / 4);opacity:0.8; margin: 0px var(--border)"></ossegment>
					<ossegment bg=${c}></ossegment>
				</oshorz>
				<osinner>
					<osframe border=${c}></osframe>
				</osinner>
				<oshorz>
					<ossegment bg=${c}></ossegment>
					<ossegment>${label?`<osh color=${c=='black'?DEFAULTCOLOR:c}>${label}</osh>`:``}</ossegment>
					<ossegment bg=${c}></ossegment>
				</oshorz>
			</osmiddle>	
			<osvert>
				<ossegment bg=${c}></ossegment>
				<ossegment bg=${c} style="opacity:0.8; margin: var(--border) 0px var(--border)"></ossegment>
				<ossegment bg=${c}></ossegment>
			</osvert>			
		</ospanel>
	`);

	let $bgs = self.$el.find('[bg]');
	let $colors = self.$el.find('[color]');
	let $borders = self.$el.find('[border]');

	self.$inner = self.$el.find('osinner');

	self.reskin = function(c,label){
		//self.$el.find('ossegment[bg],oshorz[bg]').attr('bg',c);
		//self.$el.find('osframe[border]').attr('border',c);
		//self.$el.find('osh[color]').attr('color',c=='black'?DEFAULTCOLOR:c);
		$bgs.attr('bg',c);
		$borders.attr('border',c);
		$colors.attr('color',c=='black'?DEFAULTCOLOR:c);
		if(label) self.$el.find('osh').text(label);
	}
}

window.OSMenu = function(n,list){
	let self = this;
	self.$el = $('<osmenu>');

	let bOn = false;
	let visible = []; // indexes into list of the items shown, top to bottom

	let $items = [];
	for(var i in list){
		$items[i] = $('<osmenuitem>')
		.appendTo(self.$el)
		.text(list[i].name)
		.attr('bg',list[i].color)
		.attr('n',i)
		.click(doSelect);
	}

	// 'twin': this side's games, with the twin games in place of their single-player versions
	// 'solo': every single-player game from both sides (the other side is switched off)
	// 'off':  nothing
	self.setMode = function(mode){
		visible = [];
		for(var i=0; i<list.length; i++){
			let show =
				mode=='twin' ? (!list[i].hasTwin && !list[i].soloOnly) :
				mode=='solo' ? !list[i].takeover :
				false;
			$items[i].toggle(show);
			if(show) visible.push(i);
		}
		if(bOn) self.setOnOff(true);
	}
	self.setMode('twin');

	function doSelect() {
		let n = $(this).attr('n');
		self.callbackSelect(n);
	}

	let interval = undefined;

	self.setOnOff = function(b){

		bOn = b;
		clearInterval(interval);

		if( b ) for( var row=0; row<visible.length; row++ ) for(var x=0; x<8; x++) launchpad.setXY(n,x,row,list[visible[row]].color,x==0?0.5:1);
		else launchpad.clear(n);

		launchpad.commit(n);

		if(b) interval = setInterval(function(){ self.setOnOff(b) }, 500);
	}

	self.trigger = function(row) {
		if(bOn && visible[row] != undefined) $items[visible[row]].click();
	}
}

window.OSToast = function(argument) {
	let self = this;
	self.$el = $('<ostoast>');
	
	let panel = new OSPanel('red', undefined);
	panel.$el.appendTo(self.$el);

	let $inner = $('<ostoastinner color=red>').appendTo(panel.$inner);

	$inner.html('TOAST TOAST TOAST TOAST<br>TOAST TOAST TOAST TOAST<br>TOAST TOAST TOAST TOAST');

	self.$el.hide();
}

window.OSBox = function(MENU,nBox,color,header,getNextDamageForType,takeover){

	const audio = new AudioContext();
	audio.add('blip','./audio/sfx-blip.mp3');

	let self = this;
	self.type = undefined;
	let $el = $('<osbox>');
	
	let panel = new OSPanel(color, header);
	panel.$el.appendTo($el);

	let panelGlow = new OSPanel('cyan', undefined);
	panelGlow.$el.prependTo(panel.$el);
	panelGlow.$el.css({
		'position':'absolute',
		'inset':'0px',
		'filter':'blur(20px)',
		'opacity':'0.4',
	})

	panelGlow.$inner.css({
		'background-color':'var(--cyan)',
		'opacity':'0.25',
	});

	let instanceToy = undefined;

	self.$el = $el;

	
	let $inner = $('<osboxinner>').appendTo(panel.$inner);

	let menu = new OSMenu(nBox, MENU);
	menu.$el.appendTo($inner);
	menu.setOnOff(true);

	menu.callbackSelect = function(n){

		audio.play('blip',true);
		menu.setOnOff(false);

		let selection = MENU[n];

		// a twin game takes a _twin problem first; a single game takes the normal one first
		let types = selection.takeover ? [selection.twinType, selection.type] : [selection.type, selection.twinType];
		let damage = undefined;
		for(var t in types) if(!damage && types[t]) damage = getNextDamageForType(types[t]);

		// some toys take over both screens and both Launchpads
		if(selection.takeover && takeover){
			takeover(selection, damage);
			return;
		}

		self.open(selection, damage);
	}

	// the puzzle (and the problem it is solving) currently open on this side, if any
	self.current = undefined;

	self.open = function(selection, damage){

		menu.setOnOff(false);
		$inner.attr('mode','toy');

		self.retoy(
			damage?damage.type:selection.type, // the problem it reports fixed
			selection.color,
			selection.name,
			selection.toy,
			damage?(damage.params?damage.params:[1]):undefined,
		)

		panel.reskin(selection.color, selection.name);

		self.current = damage?{selection:selection, damage:damage}:undefined;

		if(!damage){
			let toyNominal = instanceToy;
			setTimeout(function(){
				if(instanceToy != toyNominal) return; // something else has taken this side since
				audio.play('blip',true);
				self.reset();
			},2000);
		}
	}

	self.$toy = $('<ostoy>').appendTo($inner);

	self.retoy = function(type,color,header,toy,params){

		self.$toy.empty();

		//janky way of passing params
		if(!params) params = [];

		instanceToy = new toy(nBox,function(){
			sendEvent('fix_problem',{warning_id:type});
			self.reset();
		},params[0],params[1],params[2]);
		instanceToy.$el.appendTo(self.$toy);

		if(!params.length){
			let $overlay = $('<osoverlay>').appendTo(self.$toy).attr('color',color);
			new OSType('ALL SYSTEMS NOMINAL').$el.appendTo($overlay);
		}

		self.type = type;
	}

	// show one screen's view of a toy that spans both sides (see OS.takeover)
	// returns the puzzle it displaced (still unsolved), so it can go back in the queue
	self.showShared = function(type,color,header,shared,$view,isNominal){
		let displaced = self.current;
		self.current = undefined;
		if(instanceToy && instanceToy.turnOnOff && !instanceToy.isShared) instanceToy.turnOnOff(false);
		menu.setOnOff(false);
		$inner.attr('mode','toy');
		self.$toy.empty();
		$view.appendTo(self.$toy);
		if(isNominal){
			let $overlay = $('<osoverlay>').appendTo(self.$toy).attr('color',color);
			new OSType('ALL SYSTEMS NOMINAL').$el.appendTo($overlay);
		}
		panel.reskin(color, header);
		instanceToy = {
			isShared:true,
			triggerXY:function(x,y){ if(shared.triggerXY) shared.triggerXY(x,y,nBox) },
			untriggerXY:function(x,y){ if(shared.untriggerXY) shared.untriggerXY(x,y,nBox) },
			turnOnOff:function(b){ if(shared.turnOnOff) shared.turnOnOff(b) },
		};
		self.type = type;
		return displaced;
	}

	self.reset = function(){
		if(instanceToy && instanceToy.turnOnOff) instanceToy.turnOnOff(false);
		$inner.attr('mode','menu');
		panel.reskin(color, header);

		menu.setOnOff(true);

		instanceToy = undefined;

		self.type = undefined;
		self.current = undefined;
	}

	self.triggerXY = function(x,y){
		if( instanceToy && instanceToy.triggerXY ) instanceToy.triggerXY(x,y);
		else if(menu) menu.trigger(y);
	}

	self.untriggerXY = function(x,y){
		if( instanceToy && instanceToy.untriggerXY ) instanceToy.untriggerXY(x,y);
	}

	self.cancel = function(){
		self.reset();
	}

	self.enabled = true;

	// see OSMenu.setMode. 'off' hides and disables this side; returns any unsolved puzzle it closed
	self.setMode = function(mode){
		menu.setMode(mode);
		let displaced = undefined;
		if(mode=='off'){
			if(self.enabled){
				displaced = self.current;
				if(instanceToy) self.reset();
				self.setOnOff(false);
				self.enabled = false;
			}
		} else if(!self.enabled){
			self.enabled = true;
			self.setOnOff(true);
		}
		return displaced;
	}

	self.setOnOff = function(b){
		menu.setOnOff(b);
		
		if(b) $el.animate({bottom:'40px'});
		else $el.animate({bottom:'-500px'});
	}

	self.setOnOff(true);
}

window.OS = function(){

	// A twin game and its single-player version solve the same problems: the normal type
	// (plasma_fire / ship_docked) or its twinType (plasma_fire_twin / ship_docked_twin).
	// Twin games take a _twin problem first, single games the normal one. The menu mode picks which version is offered.
	const MENU = [
	[
		{type:'circuit_damage', 	toy:PowerDiverter,		name:'REPOWER', 	color:'yellow'},
		{type:'plasma_fire', 		toy:FireSuppression,	name:'AIRLOCKER', color:'pink', hasTwin:true, twinType:'plasma_fire_twin'},
		{type:'plasma_fire', 		toy:TwinFireSuppression,name:'TWIN AIRLOCKER', color:'pink', takeover:true, twinType:'plasma_fire_twin'},
		{type:'whale_song', 		toy:MelodyMatch,		name:'TRANSMITTER', color:'purple'},
		{type:'ship_docked', 		toy:TwinUndocker,		name:'TWIN UNDOCKER', color:'green', takeover:true, twinType:'ship_docked_twin'},
		], [
		{type:'ship_docked', 		toy:Undocker,			name:'UNDOCKER', 	color:'green', hasTwin:true, twinType:'ship_docked_twin'},
		{type:'ship_docked', 		toy:TwinUndocker,		name:'TWIN UNDOCKER', color:'green', takeover:true, twinType:'ship_docked_twin'},
		{type:'circuit_damage', 	toy:PowerDiverter,		name:'REPOWER', 	color:'yellow'},
		{type:'plasma_fire', 		toy:FireSuppression,	name:'AIRLOCKER', color:'pink', hasTwin:true, twinType:'plasma_fire_twin'},
		{type:'plasma_fire', 		toy:TwinFireSuppression,name:'TWIN AIRLOCKER', color:'pink', takeover:true, twinType:'plasma_fire_twin'},
		{type:'data_corruption', 	toy:Rubix,				name:'UNSCRAMBLER', color:'blue'},
		]
	]

	// in solo mode one side offers every single-player game, so add the other side's to each menu
	for(var i=0; i<MENU.length; i++){
		let own = MENU[i].filter(function(item){ return !item.takeover }).map(function(item){ return item.type });
		let other = MENU[(i+1)%MENU.length];
		for(var j in other){
			if(other[j].takeover || own.includes(other[j].type)) continue;
			let extra = Object.assign({}, other[j], {soloOnly:true});
			MENU[i].push(extra);
			own.push(extra.type);
		}
	}

	window.setupTone = async function(){
		await Tone.start()

		window.meter = new Tone.Meter();
		window.mic = new Tone.UserMedia().connect(meter);
		window.sampleRate = Tone.getContext().sampleRate;
		window.waveform = new Tone.Waveform();
		
		mic.open().then(() => {
			console.log("mic open");
			window.mic.connect(meter).connect(waveform);
		}).catch(e => {
			console.log("mic not open",e);
		});
	}

	window.setupTone();

	const GRID = 40;
	const WIDTH = 5000;

	window.launchpad = new LaunchpadController();
	window.socket = new HASocket();

	let colors = ['yellow','cyan','purple','pink'];

	let boxes = [undefined,undefined];
	let toasts = [undefined,undefined];

	let $container = $(`<oscontainer>
		<osbg>
			<osgradient></osgradient>
		</osbg>
		<osfg>
			<osscreen position='left'></osscreen><osscreen position='center'>
				<osalerts></osalerts>
			</osscreen><osscreen position='right'></osscreen>
		</osfg>
	</oscontainer>`).appendTo('body');


	let $bg = $container.find('osbg');
	let $fg = $container.find('osfg');
	
	let $center = $container.find('[position="center"]');
	let $left = $container.find('[position="left"]');
	let $right = $container.find('[position="right"]');

	let frame = new OSPanel('black');
	frame.$el.appendTo($bg).css({
		position:'absolute', 
		inset: '0px',
		margin:GRID,
	});

	let panelGlow = new OSPanel('cyan', undefined);
	panelGlow.$el.prependTo(frame.$el);
	panelGlow.$el.css({
		'position':'absolute',
		'inset':'0px',
		'filter':'blur(90px)',
		'opacity':'1',
	})

	let $debug = $(`
		<debug>
			<debuglaunchpads></debuglaunchpads>
			<debugevents><h1>OS</h1></debugevents>
			<debugevents><h1>PROBLEM</h1></debugevents>
			<debugevents><h1>QUEUE</h1><debugqueue></debugqueue></debugevents>
			
		</debug>
	`).appendTo("body");

	window.launchpad.$el.appendTo($debug.find('debuglaunchpads'));

	let audio = new AudioContext();
	audio.add('alert','./audio/sfx-alert.mp3',0.5);
	audio.add('alarm','./audio/sfx-alarm.mp3',0.1,true);
	audio.add('boom','./audio/sfx-boom.mp3',0.5);

	function showChapter(n,title){
		$('chapterline').eq(0).text('CHAPTER '+n);
		$('chapterline').eq(1).text(title);

		$('chapter')
		.css({'opacity':0})
		.animate({'opacity':1},100)
		.delay(3000)
		.animate({'opacity':0},1000);

		audio.play('boom',true);
	}

	let queue = [];

	function doScreenShake(){
		audio.play('boom',true);
		//screenshake
		$($container)
		.animate({bottom:-10,left:-10},20)
		.animate({bottom:10,left:10},20)
		.animate({bottom:-20,left:-50},20)
		.animate({bottom:0,left:-10},20)
		.animate({bottom:20,left:0},20);
	}

	function doDamage( damage ){

		//ouch
		//audio.play('alert',true);

		//doScreenShake();
		
		queue.push(damage);
		renderQueue();
	}

	function getNextDamageForType(type){
		for(var i in queue){
			if(queue[i].type == type){
				let damage = queue.splice(i,1)[0];
				renderQueue();
				return damage;
			}
		}
		return undefined;
	}

	function renderQueue(){
		let text = '';
		for(var i in queue) text = text + '! '+ queue[i].type + '<br>'
		$debug.find('debugqueue').html(text);
	}

	function getOpenSlot(){
		for(var b=0; b<boxes.length; b++) if(!boxes[b]) return b;
		return -1;
	}

	function doNextQueue(){

		if(!queue.length) return;

		let tiedTo = queue.shift();

		//let n = getOpenSlot();

		let n = 0;

		//let box = new OSBox( n, tiedTo.type, tiedTo.color, tiedTo.name, tiedTo.toy, tiedTo.params );
		
		let box = boxes[n];
		box.retoy( tiedTo.type, tiedTo.color, tiedTo.name, tiedTo.toy, tiedTo.params );
		box.$el.css({bottom:-800});
		box.$el.appendTo(n==0?$left:$right);
		box.warning = tiedTo.warning;

		boxes[n] = box;
	}

	let activeTwin = undefined; // the twin game running across both sides, if any

	// run one toy across both screens and both Launchpads
	function takeover(selection, damage){
		let params = damage?(damage.params?damage.params:[1]):undefined;
		let type = damage?damage.type:selection.type; // the problem it reports fixed
		let done = false;
		let finish = function(){
			if(done) return;
			done = true;
			if(activeTwin && activeTwin.finish==finish) activeTwin = undefined;
			for(var b in boxes) if(boxes[b].type==type) boxes[b].reset();
		}
		activeTwin = {damage:damage, finish:finish};

		let shared = new selection.toy([0,1], function(){
			sendEvent('fix_problem',{warning_id:type});
			finish();
		}, params?params[0]:undefined);

		for(var b=0; b<boxes.length; b++){
			let was = boxes[b].showShared(type, selection.color, selection.name, shared, shared.$els[b], !params);
			// an unsolved puzzle was open on this side: it isn't fixed, so put it back in the
			// queue to be picked from the menu again once the twin game is over
			if(was) queue.unshift(was.damage);
		}
		renderQueue();

		if(!params) setTimeout(finish,2000);
	}

	let OSWarning = function(text){
		let self = this;
		self.$el = $('<debugalert>').html(text);
	}

	let n = 1000;
	

	for(var i=0; i<MENU.length; i++){
		let box = new OSBox( MENU[i], i, 'black', i==0?'PORT MATRIX':'STARBOARD MATRIX', getNextDamageForType, takeover );
		box.$el.appendTo(i==0?$left:$right);
		boxes[i] = box;

		let toast = new OSToast( i, 'red' );
		toast.$el.appendTo(i==0?$left:$right);
		toasts[i] = toast;
	}

	setInterval(function(){

		let w = $('body').width();
		if(w<WIDTH){
			let scale = w/WIDTH;
			$($container).css('transform','scale('+scale+')');
		} else {
			$($container).css('transform','scale(1)');
		}

		let timeNow = new Date().getTime();
		let timeElapsed = timeNow - timeMove;
		if(timeElapsed>2000) $debug.attr('hidden','true');
	
	},1000);

	//for iterating puzzles
	let N = {};

	function addDebug( type, fn, nColumn=0 ){
		$(`<button>${type}</button>`).appendTo($debug.find('debugevents').eq(nColumn)).click(function(){
			fn();
		});
		window.socket.on( type, fn );
	}

	function addToy( type, nColumn=1 ){
		N[type] = 0;
		//iterate severity on click
		$(`<button>start ${type}</button>`).appendTo($debug.find('debugevents').eq(nColumn)).click(function(){
			doStartProblem({ 
				warning_id:type, 
				severity:N[type]++ });
		});

		$(`<button>fix ${type}</button>`).appendTo($debug.find('debugevents').eq(nColumn)).click(function(){
			doFixProblem({ warning_id:type } );
		});

		//otherwise capture severity from message
		/*window.socket.on( 'warn_'+type, function(e){
			doDamage({ 
				type:type, 
				params:[e.severity] } );
		} );

		window.socket.on( 'fix_'+type, function(e){
			doFixType({ type:type });
		});*/
	}

	function doShake(){
		doScreenShake();
		audio.play('boom',true);
	}

	function doToast(){
		frame.$el.find('osvert').eq(0).css({width:'calc( 5 * var(--grid))'}); 
		toasts[0].$el.show();
	}

	addDebug( 'os_reset', reset );
	addDebug( 'os_init_mic', init );
	addDebug( 'os_on', doOn );
	addDebug( 'os_off', doOff );
	addDebug( 'os_text', doSentence );
	addDebug( 'os_video', doTransmission );
	addDebug( 'os_shake', doShake );
	addDebug( 'os_code', doCode );
	addDebug( 'os_toast', doToast );
	addDebug( 'os_twin_mode', function(){ setMode('twin') } );
	addDebug( 'os_left_mode', function(){ setMode('left') } );
	addDebug( 'os_right_mode', function(){ setMode('right') } );

	addDebug( 'start_problem', doStartProblem );
	addDebug( 'fix_problem', doFixProblem );

	addToy( 'circuit_damage' );
	addToy( 'plasma_fire' );
	addToy( 'plasma_fire_twin' );
	addToy( 'data_corruption' );
	addToy( 'whale_song' );
	addToy( 'ship_docked' );
	addToy( 'ship_docked_twin' );

	setMode('twin');

	const palette = ['red','yellow','green','blue','purple','cyan','white','black'];
	//for(let c in palette) addDebug( 'code_'+palette[c], function(){ doCode(palette[c]) }, 2 );

	function doCode(params){
		let color = params.color;
		frame.reskin(color);
	}

	let $alerts = $('<debugalerts>').appendTo($debug);

	function doTransmission(){
		let panel = new OSPanel('blue', 'INCOMING TRANSMISSION');
		panel.$el.appendTo($center);
		panel.$el.css({margin:GRID});
		$('<video src="./video/klingon.mp4" autoplay/>').appendTo(panel.$inner)[0].addEventListener('ended',function(){
			panel.$el.remove();
		},false);
	};

	function doStartProblem(params){
		console.log('doStartProblem',params);
		let type = params.warning_id;
		let severity = params.severity;
		doDamage({type:type,params:[severity]});
	}

	function doFixProblem(params){
		console.log('doFixProblem',params);
		let type = params.warning_id;
		
		for(var b in boxes) if( boxes[b].type == type) boxes[b].cancel();

		for(var q=0; q<queue.length; q++){
			if(queue[q].type == type){
				queue.splice(q,1);
				q--;
			}
		}

		renderQueue();
	}

	function reset(){
		window.location = window.location;
	}

	function init(){
		if( !window.meter ) window.setupTone();
	}

	function msg(e){
		let txt = e.text;
		let arr = txt.split(' ');

		let $msg = $('<osmsg>').appendTo($center);

		for(var n=0; n<arr.length; n++){
			$('<osmsgword>').text(arr[n]).appendTo($msg)
			.css({opacity:0,top:50})
			.delay(n*250)
			.animate({opacity:1,top:0})
			.delay(3000)
			.animate({opacity:0,top:-50});
		}

		setTimeout(function(){
			$msg.remove();
		}, 4000 + n*250);
	}

	function doSentence(){
		msg({text:'Song friend home burned. Metal friend flee metal hunter.'})
	}

	// 'twin' (default): both sides, with the twin games in place of their single-player versions
	// 'left' / 'right': only that side, offering every single-player game; the other side is hidden and ignored
	function setMode(mode){
		window.osMode = mode;

		// a twin game needs both sides: stop it, unsolved, if leaving twin mode
		if(mode!='twin' && activeTwin){
			let twin = activeTwin;
			twin.finish();
			if(twin.damage) queue.unshift(twin.damage);
		}

		for(var b=0; b<boxes.length; b++){
			let boxMode = mode=='twin' ? 'twin' : (b==(mode=='left'?0:1)) ? 'solo' : 'off';
			let displaced = boxes[b].setMode(boxMode);
			if(displaced) queue.unshift(displaced.damage); // closed unsolved: keep it queued
		}
		renderQueue();

		$debug.find('button').filter(function(){ return /^os_(twin|left|right)_mode$/.test($(this).text()) })
			.each(function(){ $(this).toggleClass('active', $(this).text() == 'os_'+mode+'_mode') });
	}

	function doOn(){
		for(var b in boxes) if(boxes[b].enabled) boxes[b].setOnOff(true);
	}

	function doOff(){
		for(var b in boxes) boxes[b].setOnOff(false);
	}

	window.launchpad.listen(function(n,x,y,b){
		if(!boxes[n] || !boxes[n].enabled) return;

		if(b) boxes[n].triggerXY(x,y);
		if(!b) boxes[n].untriggerXY(x,y);
	})

	let timeMove = new Date().getTime();
	$(document).on('mousemove',function(){
		timeMove = new Date().getTime();
		$debug.removeAttr('hidden');
	})
}