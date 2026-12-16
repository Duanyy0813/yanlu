const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const fs=require('fs'), path=require('path');
const out=path.join(__dirname,'..','_tts'); fs.mkdirSync(out,{recursive:true});
const lines=[
 ['zh-CN-XiaoxiaoNeural','各位好，今天我们开一个产品周会，主要同步一下智能会议助手的进展。'],
 ['zh-CN-YunxiNeural','好的。研发这边，实时转写和声纹区分已经跑通了，本周主要在处理长会议下的稳定性问题。'],
 ['zh-CN-XiaoyiNeural','设计稿我已经更新了一版，新的录音页面会把实时字幕放在中间，右边显示每位发言人的时长占比。'],
 ['zh-CN-XiaoxiaoNeural','我比较关心响应速度。从开始说话到文字上屏，现在大概需要多久？'],
 ['zh-CN-YunxiNeural','本地的流式识别基本是准实时的，延迟在一秒以内。每句话结束后，我们还会再做一次离线精修，加上标点。'],
 ['zh-CN-XiaoxiaoNeural','那很好。纪要部分呢？会议结束之后，能不能直接生成一份可以发给所有人的文档？'],
 ['zh-CN-YunxiNeural','可以。总结调用云端大模型，导出支持 Word 和 Markdown。需要提醒的是，音频不会上传，只发送文本内容。'],
 ['zh-CN-XiaoyiNeural','我建议在结束页加一个整理中的过程提示，分步骤展示转写收尾、声纹校准、生成纪要和导出文档。'],
 ['zh-CN-XiaoxiaoNeural','同意。另外，会后能不能自动把行动项整理成表格，写清楚负责人和截止时间？'],
 ['zh-CN-YunxiNeural','我下周一开始做，预计周三完成。接口这边我会先跟模型组确认字段。'],
 ['zh-CN-XiaoyiNeural','我这边周二之前把空状态和加载状态的设计稿补齐。'],
 ['zh-CN-XiaoxiaoNeural','那我们来确认一下：第一，本周五封版，下周一灰度发布；第二，会议纪要默认导出 Word 文档；第三，行动项必须包含负责人。'],
 ['zh-CN-YunxiNeural','收到，没问题。还有一点，声纹库要支持用户手动改名和合并，避免自动聚类出错。'],
 ['zh-CN-XiaoxiaoNeural','对，这个也排进下个迭代。今天就到这里，大家辛苦了。']
];
(async()=>{
 for(let i=0;i<lines.length;i++){
  const [voice,text]=lines[i];
  const tts=new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const fname=path.join(out,'line_'+(i+1)+'.mp3');
  await new Promise((resolve,reject)=>{
    const {audioStream} = tts.toStream(text);
    const w=fs.createWriteStream(fname);
    audioStream.on('data',c=>w.write(c));
    audioStream.on('end',()=>{w.end(); console.log('ok',i+1,voice,fname); resolve();});
    audioStream.on('error',reject);
    setTimeout(()=>resolve(),60000);
  });
 }
 console.log('TTS_DONE');
})().catch(e=>{console.error('TTS_ERR',e);process.exit(1);});
