import { expect, it } from 'vitest';
import { question, questions, needsAnswer } from './waiting';
import type { Conversation, Message, ActiveRun } from '../types/protocol';

const msg: Message = { id:'m', conversation:'thread', role:'agent', at:1, blocks:[{kind:'card',card:{type:'choices',title:'Tea?',options:['Yes','No']}}] };
it('activates only a finished unanswered card', () => {
  expect(question([msg])?.title).toBe('Tea?');
  expect(question([{...msg,status:'streaming'}])).toBeUndefined();
  expect(question([msg,{...msg,role:'person'}])).toBeUndefined();
  expect(question([{...msg,blocks:[{kind:'card',card:{...msg.blocks[0].card,chosen:'Yes'}}]}])).toBeUndefined();
});
it('routes to the right thread and keeps room approvals separate', () => {
  const chats = [{id:'main'}, {id:'thread'}] as Conversation[];
  const approvals = [{run:'r',call:'x',title:'Run?'}];
  const runs = {r:{run:'r',agent:'a',message:'m',conversation:'room'}} as Record<string,ActiveRun>;
  expect(needsAnswer(chats,{thread:[msg]},approvals,runs)?.id).toBe('thread');
  expect(needsAnswer([{id:'room'} as Conversation],{},approvals,runs)?.title).toBe('Run?');
});
it('stays open when another agent speaks, and when the person answers another question', () => {
  const words: Message = {...msg,id:'n',agent:'b',blocks:[{kind:'text',text:'Also'}]};
  const other: Message = {...msg,id:'o',agent:'b',blocks:[{kind:'card',card:{type:'choices',title:'Milk?',options:['Yes','No'],chosen:'No'}}]};
  const answer: Message = {...msg,id:'p',role:'person',blocks:[{kind:'text',text:'No'}],answer:{message:'o',how:'picked'}};
  expect(question([msg,words])?.title).toBe('Tea?');
  expect(questions([msg,other,answer]).map(c => c.title)).toEqual(['Tea?']);
  expect(questions([msg,words,{...msg,id:'q',role:'person',blocks:[]}])).toEqual([]);
});
