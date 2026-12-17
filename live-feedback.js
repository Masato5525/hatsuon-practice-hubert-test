// Advisory text derived from acoustic proximity, never a diagnosis of articulation.
(function(root){
'use strict';
function describe(point,compare=root.VowelCompare.compare){
 if(!point)return '発音位置を測定できません。一定の声量でゆっくり発声してください。';
 const result=compare({...point,flags:[]});
 const name=result.match(/^響きが近い候補は「([あいうえお])」です。$/)?.[1];
 if(name==='う')return '音響的には研究データの「う」に近い候補です。舌の前側を少し前へ動かす意識をし、唇をすぼめすぎていないか鏡で確認してみてください。舌や唇の実際の位置は音声だけでは分かりません。';
 if(name==='え')return '音響的には研究データの「え」に近い候補です。口を開きすぎていないか確認し、舌の前側を少し高くする意識を試してください。舌や口の実際の状態は音声だけでは分かりません。';
 if(name==='い')return '音響的には研究データの「い」に近い候補です。今の口の形と舌の位置を保つ意識をしてみてください。発音の正しさを判定した結果ではありません。';
 return '研究データとの比較では候補を十分に絞れません。一定の声量でゆっくり発声し、点の動きを見てください。';
}
root.LiveFeedback={describe};
})(globalThis);
