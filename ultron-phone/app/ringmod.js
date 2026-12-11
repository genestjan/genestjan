/*
 * Ring modulator copied from Pizzicato (https://github.com/alemangui/pizzicato):
 * src/Effects/RingModulator.js and the getDryLevel/getWetLevel helpers in src/Util.js.
 * Pizzicato's version is based on BBC R&D's Web Audio ring modulator, the classic
 * Dalek voice: http://webaudio.prototyping.bbc.co.uk/ring-modulator/
 *
 * What changed from Pizzicato: it takes an AudioContext instead of the Pizzicato
 * global, it is a plain object instead of a Pizzicato effect, and it has stop().
 * The signal graph, the diode curve and the gain and compressor values are unchanged.
 *
 * Ultron's setting, a 40 Hz carrier kept low in the mix, follows voicebox's
 * battle_droid example (https://github.com/austin-bowen/voicebox, MIT):
 * RingMod(carrier_freq=40, dry=0.75, wet=0.25).
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2016 Alejandro Mantecon Guillen
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE. */
(function (root) {
  "use strict";

  function getDryLevel(mix) {
    if (typeof mix !== "number" || mix > 1 || mix < 0) return 0;
    if (mix <= 0.5) return 1;
    return 1 - ((mix - 0.5) * 2);
  }

  function getWetLevel(mix) {
    if (typeof mix !== "number" || mix > 1 || mix < 0) return 0;
    if (mix >= 0.5) return 1;
    return 1 - ((0.5 - mix) * 2);
  }

  function DiodeNode(context) {
    this.context = context;
    this.node = context.createWaveShaper();
    this.vb = 0.2;
    this.vl = 0.4;
    this.h = 1;
    this.setCurve();
  }
  DiodeNode.prototype.setDistortion = function (distortion) {
    this.h = distortion;
    return this.setCurve();
  };
  DiodeNode.prototype.setCurve = function () {
    var samples = 1024, wsCurve = new Float32Array(samples), i, v, value;
    for (i = 0; i < samples; i++) {
      v = (i - samples / 2) / (samples / 2);
      v = Math.abs(v);
      if (v <= this.vb) {
        value = 0;
      } else if ((this.vb < v) && (v <= this.vl)) {
        value = this.h * ((Math.pow(v - this.vb, 2)) / (2 * this.vl - 2 * this.vb));
      } else {
        value = this.h * v - this.h * this.vl + (this.h * ((Math.pow(this.vl - this.vb, 2)) / (2 * this.vl - 2 * this.vb)));
      }
      wsCurve[i] = value;
    }
    return (this.node.curve = wsCurve);
  };
  DiodeNode.prototype.connect = function (destination) {
    return this.node.connect(destination);
  };

  // options: { speed: Hz (0-2000), distortion: 0.2-50, mix: 0-1 }. Pizzicato's defaults are 30, 1, 0.5.
  function RingModulator(ctx, options) {
    options = options || {};
    var speed = options.speed == null ? 30 : options.speed;
    var distortion = options.distortion == null ? 1 : options.distortion;
    var mix = options.mix == null ? 0.5 : options.mix;

    this.inputNode = ctx.createGain();
    this.outputNode = ctx.createGain();
    this.dryGainNode = ctx.createGain();
    this.wetGainNode = ctx.createGain();

    // vIn is the modulation oscillator input, vc is the audio input.
    this.vIn = ctx.createOscillator();
    this.vIn.start(0);
    this.vInGain = ctx.createGain();
    this.vInGain.gain.value = 0.5;
    this.vInInverter1 = ctx.createGain();
    this.vInInverter1.gain.value = -1;
    this.vInInverter2 = ctx.createGain();
    this.vInInverter2.gain.value = -1;
    this.vInDiode1 = new DiodeNode(ctx);
    this.vInDiode2 = new DiodeNode(ctx);
    this.vInInverter3 = ctx.createGain();
    this.vInInverter3.gain.value = -1;
    this.vcInverter1 = ctx.createGain();
    this.vcInverter1.gain.value = -1;
    this.vcDiode3 = new DiodeNode(ctx);
    this.vcDiode4 = new DiodeNode(ctx);

    this.outGain = ctx.createGain();
    this.outGain.gain.value = 3;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -24;
    this.compressor.ratio.value = 16;

    // dry mix
    this.inputNode.connect(this.dryGainNode);
    this.dryGainNode.connect(this.outputNode);

    // wet mix
    this.inputNode.connect(this.vcInverter1);
    this.inputNode.connect(this.vcDiode4.node);
    this.vcInverter1.connect(this.vcDiode3.node);
    this.vIn.connect(this.vInGain);
    this.vInGain.connect(this.vInInverter1);
    this.vInGain.connect(this.vcInverter1);
    this.vInGain.connect(this.vcDiode4.node);
    this.vInInverter1.connect(this.vInInverter2);
    this.vInInverter1.connect(this.vInDiode2.node);
    this.vInInverter2.connect(this.vInDiode1.node);
    this.vInDiode1.connect(this.vInInverter3);
    this.vInDiode2.connect(this.vInInverter3);
    this.vInInverter3.connect(this.compressor);
    this.vcDiode3.connect(this.compressor);
    this.vcDiode4.connect(this.compressor);
    this.compressor.connect(this.outGain);
    this.outGain.connect(this.wetGainNode);

    // line out
    this.wetGainNode.connect(this.outputNode);

    this.vIn.frequency.value = speed;
    var diodes = [this.vInDiode1, this.vInDiode2, this.vcDiode3, this.vcDiode4];
    for (var i = 0; i < diodes.length; i++) diodes[i].setDistortion(distortion);
    this.dryGainNode.gain.value = getDryLevel(mix);
    this.wetGainNode.gain.value = getWetLevel(mix);
  }
  RingModulator.prototype.stop = function () {
    try { this.vIn.stop(); } catch (e) {}
    try { this.outputNode.disconnect(); } catch (e) {}
  };

  root.RingModulator = RingModulator;
})(window);
