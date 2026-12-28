import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../App';
import { WeaveProvider } from '../state/store';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});
function demo() {
  window.history.replaceState(null, '', '/?demo=1');
  render(<WeaveProvider><App /></WeaveProvider>);
}
it('selects by letter in a channel and folds the question', async () => {
  demo();
  fireEvent.click(await screen.findByRole('button',{name:/Project team, Waiting for you/i}));
  const option = await screen.findByRole('button',{name:/The whole week/i});
  fireEvent.keyDown(option,{key:'b'});
  expect(await screen.findByText(/Answered: The whole week/)).toBeTruthy();
  expect(screen.queryByRole('button',{name:/The whole week/i})).toBeNull();
});
it('remembers the last details tab', async () => {
  demo();
  fireEvent.click(await screen.findByTitle(/Open details/i));
  const advanced = await screen.findByRole('tab',{name:'Advanced'});
  fireEvent.click(advanced);
  expect(within(screen.getByRole('tabpanel')).getByText('Threads')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Close details'));
  fireEvent.click(screen.getByTitle(/Open details/i));
  expect(screen.getByRole('tab',{name:'Advanced'}).getAttribute('aria-selected')).toBe('true');
});
it('shows three scheduled times and pauses a routine', async () => {
  demo();
  fireEvent.click(await screen.findByRole('button',{name:/Project team, Waiting for you/i}));
  expect(document.querySelectorAll('.scheduled-card li')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button',{name:'Pause routine'}));
  expect(await screen.findByRole('button',{name:'Resume routine'})).toBeTruthy();
});

it('fills an editable template without creating anything', async () => {
  demo();
  fireEvent.click(await screen.findByTitle(/Open details/i));
  fireEvent.click(await screen.findByLabelText('New routine'));
  fireEvent.click(screen.getByText('Week in review'));
  expect(screen.getByDisplayValue('16:00')).toBeTruthy();
  expect(screen.getByDisplayValue(/Summarize this week/)).toBeTruthy();
});

it('keeps a channel note when toggling its memory', async () => {
  demo();
  fireEvent.click(await screen.findByRole('button',{name:/Project team, Waiting for you/i}));
  fireEvent.click(screen.getByTitle('Open details'));
  fireEvent.click(await screen.findByTitle('Channel settings'));
  fireEvent.click(await screen.findByRole('switch', {name:/Channel memory/}));
  const field = await screen.findByPlaceholderText('Channel note');
  fireEvent.change(field, {target:{value:'Remember in here'}});
  fireEvent.click(screen.getByText('Add'));
  expect(await screen.findByText('Remember in here', {selector:'span'})).toBeTruthy();
  fireEvent.click(screen.getByRole('switch', {name:/Channel memory/}));
  expect(screen.queryByPlaceholderText('Channel note')).toBeNull();
  fireEvent.click(screen.getByRole('switch', {name:/Channel memory/}));
  expect(await screen.findByText('Remember in here', {selector:'span'})).toBeTruthy();
});

it('opens shortcuts, keeps browser modifiers and searches with command K', async () => {
  demo();
  await screen.findByTitle(/Open details/i);
  fireEvent.keyDown(window, {key:'/',ctrlKey:true,altKey:true});
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.keyDown(window, {key:'/',ctrlKey:true});
  expect(screen.getByRole('dialog',{name:'Keyboard shortcuts'})).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('dialog'), {key:'Escape'});
  fireEvent.keyDown(window, {key:'k',metaKey:true});
  expect(await screen.findByPlaceholderText('Search chats and messages')).toBeTruthy();
});
it('recalls a plain text draft without sending or replacing entered text', async () => {
  demo();
  await screen.findByTitle(/Open details/i);
  const field = document.querySelector('textarea')!;
  fireEvent.keyDown(field, {key:'ArrowUp'});
  expect(field.value).toContain('server');
  fireEvent.change(field, {target:{value:'My own words'}});
  fireEvent.keyDown(field, {key:'ArrowUp'});
  expect(field.value).toBe('My own words');
  fireEvent.change(field, {target:{value:''}});
});

it('restores a forgotten note with its site and scope', async () => {
  demo();
  fireEvent.click(await screen.findByTitle('Open details'));
  fireEvent.click(await screen.findByRole('tab', { name: 'Advanced' }));
  fireEvent.click(await screen.findByRole('button', { name: '2 memories' }));
  const field = await screen.findByLabelText('Memory note');
  fireEvent.change(field, { target: { value: 'Check the project calendar' } });
  fireEvent.change(document.querySelector('#mem-agent')!, { target: { value: 'a_1' } });
  fireEvent.change(document.querySelector('#mem-site')!, { target: { value: 'calendar.example' } });
  fireEvent.click(screen.getByText('Save note'));
  const note = (await screen.findByText('Check the project calendar')).closest('article')!;
  expect(within(note).getByText(/Added by you.*Today/)).toBeTruthy();
  fireEvent.click(within(note).getByLabelText('Delete note'));
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Delete note'));
  fireEvent.click(await screen.findByText('Undo'));
  const restored = (await screen.findByText('Check the project calendar')).closest('article')!;
  expect(within(restored).getByText('calendar.example')).toBeTruthy();
  expect(within(restored).getByText('Robin')).toBeTruthy();
});
