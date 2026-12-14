@php
	use AchttienVijftien\Erling\Component;
@endphp

{{--
	@php Component::render('@fixture/ui/Label', ['children' => $nope]); @endphp
--}}
@verbatim
	@php Component::render('@fixture/ui/Label', ['children' => $nope]); @endphp
@endverbatim
@@php Component::render('@fixture/ui/Label', ['children' => $nope]); @@endphp

<p>{{ $title }}</p>

@php
	Component::render('@fixture/ui/Label', ['children' => 'block']);
@endphp

@php(Component::render('@fixture/ui/Label', ['children' => 'statement']))
